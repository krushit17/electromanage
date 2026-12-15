import mongoose from 'mongoose';
import { Payment } from '../models/Payment.js';
import { Customer } from '../models/Customer.js';
import { Sale } from '../models/Sale.js';
import { ApiError } from '../utils/ApiError.js';
import { rupeesToPaise } from '../utils/money.js';
import { generateNextNumber } from '../utils/sequenceGenerator.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export async function receiveCustomerPayment(payload, userId, ipAddress) {
  const amountPaise = rupeesToPaise(payload.amount);
  if (amountPaise <= 0) {
    throw new ApiError(400, 'Payment amount must be greater than zero');
  }

  if (payload.idempotencyKey) {
    const existing = await Payment.findOne({ idempotencyKey: payload.idempotencyKey }).lean();
    if (existing) {
      throw new ApiError(
        409,
        `Duplicate payment prevented. Receipt ${existing.receiptNumber} was already recorded.`
      );
    }
  }

  const session = await mongoose.startSession();
  let createdPayment;
  let updatedCustomer;

  try {
    await session.withTransaction(async () => {
      const customer = await Customer.findById(payload.customerId).session(session);
      if (!customer) {
        throw new ApiError(404, 'Customer not found');
      }

      let remainingPaise = amountPaise;
      const recordedAllocations = [];
      let openingBalanceAllocatedPaise = 0;

      // 1. Apply explicit manual allocations first if provided
      const allocatedSaleIds = new Set();
      if (payload.allocations && payload.allocations.length > 0) {
        const manualTotal = payload.allocations.reduce(
          (sum, a) => sum + rupeesToPaise(a.amount),
          0
        );
        if (manualTotal > amountPaise) {
          throw new ApiError(400, 'Total allocated amount exceeds payment amount');
        }

        for (const alloc of payload.allocations) {
          const allocPaise = rupeesToPaise(alloc.amount);
          const sale = await Sale.findOne({
            _id: alloc.saleId,
            customer: customer._id,
            status: { $ne: 'CANCELLED' },
          }).session(session);

          if (!sale) {
            throw new ApiError(404, `Invoice ${alloc.saleId} not found for this customer`);
          }
          if (allocPaise > sale.dueAmountPaise) {
            throw new ApiError(
              400,
              `Allocated amount exceeds due balance on invoice ${sale.invoiceNumber}`
            );
          }

          sale.paidAmountPaise += allocPaise;
          sale.dueAmountPaise -= allocPaise;
          sale.paymentStatus = sale.dueAmountPaise === 0 ? 'PAID' : 'PARTIAL';
          await sale.save({ session });

          recordedAllocations.push({
            sale: sale._id,
            invoiceNumber: sale.invoiceNumber,
            allocatedPaise: allocPaise,
          });
          allocatedSaleIds.add(sale._id.toString());
          remainingPaise -= allocPaise;
        }
      }

      // 2. Apply remaining amount to opening balance due (if any)
      if (remainingPaise > 0 && customer.openingBalanceDuePaise > 0) {
        const applyOpening = Math.min(remainingPaise, customer.openingBalanceDuePaise);
        customer.openingBalanceDuePaise -= applyOpening;
        openingBalanceAllocatedPaise = applyOpening;
        remainingPaise -= applyOpening;
      }

      // 3. Auto-allocate remaining amount across unpaid invoices in chronological (FIFO) order
      if (remainingPaise > 0) {
        const unpaidSales = await Sale.find({
          customer: customer._id,
          status: { $ne: 'CANCELLED' },
          dueAmountPaise: { $gt: 0 },
        })
          .sort({ invoiceDate: 1, createdAt: 1 })
          .session(session);

        for (const sale of unpaidSales) {
          if (remainingPaise <= 0) break;
          if (allocatedSaleIds.has(sale._id.toString()) && sale.dueAmountPaise === 0) {
            continue;
          }
          const apply = Math.min(remainingPaise, sale.dueAmountPaise);
          if (apply <= 0) continue;

          sale.paidAmountPaise += apply;
          sale.dueAmountPaise -= apply;
          sale.paymentStatus = sale.dueAmountPaise === 0 ? 'PAID' : 'PARTIAL';
          await sale.save({ session });

          const existingAlloc = recordedAllocations.find(
            (a) => a.sale.toString() === sale._id.toString()
          );
          if (existingAlloc) {
            existingAlloc.allocatedPaise += apply;
          } else {
            recordedAllocations.push({
              sale: sale._id,
              invoiceNumber: sale.invoiceNumber,
              allocatedPaise: apply,
            });
          }
          remainingPaise -= apply;
        }
      }

      // 4. Any surplus beyond all outstanding debt becomes Customer Advance Credit
      const advanceAddedPaise = remainingPaise;
      if (advanceAddedPaise > 0) {
        customer.advanceBalancePaise += advanceAddedPaise;
      }

      // 5. Recompute authoritative outstandingBalancePaise from remaining dues
      const remainingUnpaidAgg = await Sale.aggregate([
        {
          $match: {
            customer: customer._id,
            status: { $ne: 'CANCELLED' },
            dueAmountPaise: { $gt: 0 },
          },
        },
        { $group: { _id: null, totalDue: { $sum: '$dueAmountPaise' } } },
      ]).session(session);

      const salesDuePaise = remainingUnpaidAgg[0]?.totalDue || 0;
      customer.outstandingBalancePaise = customer.openingBalanceDuePaise + salesDuePaise;
      await customer.save({ session });

      const receiptNumber = await generateNextNumber('receipt', session);
      const paymentDate = payload.paymentDate ? new Date(payload.paymentDate) : new Date();

      const [payment] = await Payment.create(
        [
          {
            receiptNumber,
            idempotencyKey: payload.idempotencyKey || undefined,
            customer: customer._id,
            paymentDate,
            amountPaise,
            paymentMethod: payload.paymentMethod,
            cashAmountPaise: payload.paymentMethod === 'CASH' ? amountPaise : 0,
            upiAmountPaise: payload.paymentMethod === 'UPI' ? amountPaise : 0,
            referenceNumber: payload.referenceNumber || '',
            notes: payload.notes || '',
            allocations: recordedAllocations,
            openingBalanceAllocatedPaise,
            advanceAddedPaise,
            source: 'CUSTOMER_PAYMENT',
          },
        ],
        { session }
      );

      await recordAuditLog(
        {
          actor: userId,
          action: 'PAYMENT_RECEIVED',
          entityType: 'Payment',
          entityId: payment._id,
          summary: `Received ₹${(amountPaise / 100).toFixed(2)} (${payload.paymentMethod}) from ${
            customer.name
          } [${receiptNumber}]`,
          metadata: {
            receiptNumber,
            amountPaise,
            advanceAddedPaise,
            allocationsCount: recordedAllocations.length,
          },
          ipAddress,
        },
        session
      );

      createdPayment = payment;
      updatedCustomer = customer;
    });
  } finally {
    await session.endSession();
  }

  return {
    payment: createdPayment.toObject(),
    customer: updatedCustomer.toObject(),
  };
}

export async function listPayments({
  customerId = '',
  paymentMethod = '',
  search = '',
  startDate = '',
  endDate = '',
  page = 1,
  limit = 25,
} = {}) {
  const filter = {};
  if (customerId) filter.customer = customerId;
  if (paymentMethod) filter.paymentMethod = paymentMethod;

  if (startDate || endDate) {
    filter.paymentDate = {};
    if (startDate) filter.paymentDate.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.paymentDate.$lte = end;
    }
  }

  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const matchingCustomers = await Customer.find({
      $or: [{ name: regex }, { mobile: regex }],
    })
      .select('_id')
      .lean();
    const custIds = matchingCustomers.map((c) => c._id);

    filter.$or = [
      { receiptNumber: regex },
      { referenceNumber: regex },
      ...(custIds.length > 0 ? [{ customer: { $in: custIds } }] : []),
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    Payment.find(filter)
      .populate('customer', 'name mobile')
      .sort({ paymentDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Payment.countDocuments(filter),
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

export async function getPaymentById(id) {
  const payment = await Payment.findById(id).populate('customer').lean();
  if (!payment) {
    throw new ApiError(404, 'Payment record not found');
  }
  return payment;
}
