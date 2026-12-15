import mongoose from 'mongoose';
import { Supplier } from '../models/Supplier.js';
import { Purchase } from '../models/Purchase.js';
import { SupplierPayment } from '../models/SupplierPayment.js';
import { ApiError } from '../utils/ApiError.js';
import { rupeesToPaise } from '../utils/money.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export async function listSuppliers({ search = '', hasOutstanding = false, page = 1, limit = 25 } = {}) {
  const filter = { isActive: true };
  if (hasOutstanding) {
    filter.outstandingBalancePaise = { $gt: 0 };
  }
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { mobile: regex }, { gstin: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    Supplier.find(filter).sort({ updatedAt: -1, name: 1 }).skip(skip).limit(limitNum).lean(),
    Supplier.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum) || 1,
    },
  };
}

export async function createSupplier(data, userId, ipAddress) {
  const existing = await Supplier.findOne({ mobile: data.mobile.trim() });
  if (existing) {
    throw new ApiError(409, `A supplier with mobile "${data.mobile}" already exists`);
  }

  const openingPaise = rupeesToPaise(data.openingBalance || 0);
  const supplier = await Supplier.create({
    name: data.name,
    mobile: data.mobile.trim(),
    address: data.address || '',
    email: data.email || '',
    gstin: (data.gstin || '').toUpperCase(),
    state: data.state || '',
    stateCode: data.stateCode || '',
    openingBalancePaise: openingPaise,
    openingBalanceDuePaise: openingPaise,
    outstandingBalancePaise: openingPaise,
    notes: data.notes || '',
  });

  await recordAuditLog({
    actor: userId,
    action: 'SUPPLIER_CREATED',
    entityType: 'Supplier',
    entityId: supplier._id,
    summary: `Created supplier "${supplier.name}"`,
    ipAddress,
  });

  return supplier.toObject();
}

export async function updateSupplier(id, data, userId, ipAddress) {
  const supplier = await Supplier.findById(id);
  if (!supplier) {
    throw new ApiError(404, 'Supplier not found');
  }

  if (data.mobile !== undefined) {
    const dup = await Supplier.findOne({ mobile: data.mobile.trim(), _id: { $ne: id } });
    if (dup) {
      throw new ApiError(409, `Another supplier already uses mobile "${data.mobile}"`);
    }
    supplier.mobile = data.mobile.trim();
  }

  if (data.name !== undefined) supplier.name = data.name;
  if (data.address !== undefined) supplier.address = data.address;
  if (data.email !== undefined) supplier.email = data.email;
  if (data.gstin !== undefined) supplier.gstin = data.gstin.toUpperCase();
  if (data.state !== undefined) supplier.state = data.state;
  if (data.stateCode !== undefined) supplier.stateCode = data.stateCode;
  if (data.notes !== undefined) supplier.notes = data.notes;
  if (data.isActive !== undefined) supplier.isActive = data.isActive;

  await supplier.save();

  await recordAuditLog({
    actor: userId,
    action: 'SUPPLIER_UPDATED',
    entityType: 'Supplier',
    entityId: supplier._id,
    summary: `Updated supplier "${supplier.name}"`,
    ipAddress,
  });

  return supplier.toObject();
}

export async function getSupplierDetails(id) {
  const supplier = await Supplier.findById(id).lean();
  if (!supplier) {
    throw new ApiError(404, 'Supplier not found');
  }

  const [purchases, payments] = await Promise.all([
    Purchase.find({ supplier: id }).sort({ purchaseDate: -1 }).limit(50).lean(),
    SupplierPayment.find({ supplier: id }).sort({ paymentDate: -1 }).limit(50).lean(),
  ]);

  return {
    supplier,
    purchases,
    payments,
    stats: {
      totalPurchases: purchases.length,
      totalPurchaseValuePaise: purchases.reduce((s, p) => s + p.grandTotalPaise, 0),
      totalPaidPaise: payments.reduce((s, p) => s + p.amountPaise, 0),
      outstandingBalancePaise: supplier.outstandingBalancePaise,
    },
  };
}

export async function recordSupplierPayment(supplierId, payload, userId, ipAddress) {
  const amountPaise = rupeesToPaise(payload.amount);
  if (amountPaise <= 0) {
    throw new ApiError(400, 'Payment amount must be greater than zero');
  }

  if (payload.idempotencyKey) {
    const existing = await SupplierPayment.findOne({ idempotencyKey: payload.idempotencyKey }).lean();
    if (existing) {
      throw new ApiError(409, `Duplicate supplier payment prevented (${existing.paymentNumber})`);
    }
  }

  const session = await mongoose.startSession();
  let createdPayment;
  let updatedSupplier;

  try {
    await session.withTransaction(async () => {
      const supplier = await Supplier.findById(supplierId).session(session);
      if (!supplier) {
        throw new ApiError(404, 'Supplier not found');
      }

      if (amountPaise > supplier.outstandingBalancePaise) {
        throw new ApiError(
          400,
          'Payment amount cannot exceed supplier outstanding payable balance'
        );
      }

      let remaining = amountPaise;
      const allocations = [];
      let openingBalanceAllocatedPaise = 0;

      if (payload.purchaseId) {
        const specificPurchase = await Purchase.findOne({
          _id: payload.purchaseId,
          supplier: supplier._id,
        }).session(session);
        if (!specificPurchase) {
          throw new ApiError(404, 'Selected purchase bill not found for this supplier');
        }
        const apply = Math.min(remaining, specificPurchase.dueAmountPaise);
        if (apply > 0) {
          specificPurchase.paidAmountPaise += apply;
          specificPurchase.dueAmountPaise -= apply;
          specificPurchase.paymentStatus = specificPurchase.dueAmountPaise === 0 ? 'PAID' : 'PARTIAL';
          await specificPurchase.save({ session });
          allocations.push({
            purchase: specificPurchase._id,
            purchaseNumber: specificPurchase.purchaseNumber,
            allocatedPaise: apply,
          });
          remaining -= apply;
        }
      }

      if (remaining > 0 && supplier.openingBalanceDuePaise > 0) {
        const applyOpening = Math.min(remaining, supplier.openingBalanceDuePaise);
        supplier.openingBalanceDuePaise -= applyOpening;
        openingBalanceAllocatedPaise = applyOpening;
        remaining -= applyOpening;
      }

      if (remaining > 0) {
        const unpaidPurchases = await Purchase.find({
          supplier: supplier._id,
          dueAmountPaise: { $gt: 0 },
        })
          .sort({ purchaseDate: 1, createdAt: 1 })
          .session(session);

        for (const pur of unpaidPurchases) {
          if (remaining <= 0) break;
          const apply = Math.min(remaining, pur.dueAmountPaise);
          pur.paidAmountPaise += apply;
          pur.dueAmountPaise -= apply;
          pur.paymentStatus = pur.dueAmountPaise === 0 ? 'PAID' : 'PARTIAL';
          await pur.save({ session });
          allocations.push({
            purchase: pur._id,
            purchaseNumber: pur.purchaseNumber,
            allocatedPaise: apply,
          });
          remaining -= apply;
        }
      }

      const unpaidAgg = await Purchase.aggregate([
        { $match: { supplier: supplier._id, dueAmountPaise: { $gt: 0 } } },
        { $group: { _id: null, totalDue: { $sum: '$dueAmountPaise' } } },
      ]).session(session);

      supplier.outstandingBalancePaise =
        supplier.openingBalanceDuePaise + (unpaidAgg[0]?.totalDue || 0);
      await supplier.save({ session });

      const count = await SupplierPayment.countDocuments().session(session);
      const paymentNumber = `SP-${String(count + 1).padStart(5, '0')}`;

      const [payment] = await SupplierPayment.create(
        [
          {
            paymentNumber,
            idempotencyKey: payload.idempotencyKey || undefined,
            supplier: supplier._id,
            purchase: payload.purchaseId || undefined,
            paymentDate: payload.paymentDate ? new Date(payload.paymentDate) : new Date(),
            amountPaise,
            paymentMethod: payload.paymentMethod,
            referenceNumber: payload.referenceNumber || '',
            notes: payload.notes || '',
            allocations,
            openingBalanceAllocatedPaise,
          },
        ],
        { session }
      );

      await recordAuditLog(
        {
          actor: userId,
          action: 'SUPPLIER_PAYMENT_RECORDED',
          entityType: 'SupplierPayment',
          entityId: payment._id,
          summary: `Paid ₹${(amountPaise / 100).toFixed(2)} to supplier ${supplier.name}`,
          ipAddress,
        },
        session
      );

      createdPayment = payment;
      updatedSupplier = supplier;
    });
  } finally {
    await session.endSession();
  }

  return {
    payment: createdPayment.toObject(),
    supplier: updatedSupplier.toObject(),
  };
}
