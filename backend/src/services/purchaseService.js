import mongoose from 'mongoose';
import { Purchase } from '../models/Purchase.js';
import { PurchaseItem } from '../models/PurchaseItem.js';
import { Supplier } from '../models/Supplier.js';
import { Product } from '../models/Product.js';
import { StockMovement } from '../models/StockMovement.js';
import { SupplierPayment } from '../models/SupplierPayment.js';
import { ApiError } from '../utils/ApiError.js';
import { rupeesToPaise } from '../utils/money.js';
import { calculateDocumentTotals, determineTaxType } from '../utils/gstCalculator.js';
import { generateNextNumber, getOrCreateSettings } from '../utils/sequenceGenerator.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export async function createPurchase(payload, userId, ipAddress) {
  const session = await mongoose.startSession();
  let createdPurchase;
  let createdItems = [];

  try {
    await session.withTransaction(async () => {
      const settings = await getOrCreateSettings(session);
      const supplier = await Supplier.findById(payload.supplierId).session(session);
      if (!supplier) {
        throw new ApiError(404, 'Supplier not found');
      }

      const productIds = payload.items.map((i) => i.productId);
      const products = await Product.find({ _id: { $in: productIds } }).session(session);
      const productMap = new Map(products.map((p) => [p._id.toString(), p]));

      const taxType =
        payload.taxType ||
        determineTaxType(
          settings.stateCode,
          supplier.stateCode,
          settings.gstConfig?.defaultTaxType || 'INTRA_STATE'
        );

      const lineInputs = payload.items.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) {
          throw new ApiError(404, `Product not found: ${item.productId}`);
        }
        return {
          product,
          quantity: Number(item.quantity),
          unitPricePaise: rupeesToPaise(item.purchasePrice),
          discountPaise: rupeesToPaise(item.discount || 0),
          gstRate: item.gstRate !== undefined ? Number(item.gstRate) : product.gstRate,
        };
      });

      const docTotals = calculateDocumentTotals({
        items: lineInputs,
        extraDiscountPaise: rupeesToPaise(payload.extraDiscount || 0),
        taxType,
        gstEnabled: true,
        priceInclusiveOfGst: false,
        applyRoundOff: false,
      });

      const paidAmountPaise = rupeesToPaise(payload.paidAmount || 0);
      if (paidAmountPaise > docTotals.grandTotalPaise) {
        throw new ApiError(400, 'Paid amount cannot exceed purchase grand total');
      }

      const dueAmountPaise = docTotals.grandTotalPaise - paidAmountPaise;
      const paymentStatus =
        dueAmountPaise === 0 ? 'PAID' : paidAmountPaise > 0 ? 'PARTIAL' : 'UNPAID';

      const purchaseNumber = await generateNextNumber('purchase', session);
      const purchaseDate = payload.purchaseDate ? new Date(payload.purchaseDate) : new Date();

      const [purchase] = await Purchase.create(
        [
          {
            purchaseNumber,
            supplierInvoiceNumber: payload.supplierInvoiceNumber.trim(),
            supplier: supplier._id,
            purchaseDate,
            taxType,
            subtotalPaise: docTotals.subtotalPaise,
            discountPaise: docTotals.discountPaise,
            taxableAmountPaise: docTotals.taxableAmountPaise,
            cgstPaise: docTotals.cgstPaise,
            sgstPaise: docTotals.sgstPaise,
            igstPaise: docTotals.igstPaise,
            totalTaxPaise: docTotals.totalTaxPaise,
            grandTotalPaise: docTotals.grandTotalPaise,
            paidAmountPaise,
            dueAmountPaise,
            paymentStatus,
            paymentMethod: paidAmountPaise === 0 ? 'CREDIT' : payload.paymentMethod,
            notes: payload.notes || '',
          },
        ],
        { session }
      );

      for (const line of docTotals.lines) {
        const updateDoc = {
          $inc: { stockQty: line.quantity },
        };
        if (payload.updateProductCostPrice !== false) {
          updateDoc.$set = { purchasePricePaise: line.unitPricePaise };
        }

        const updatedProduct = await Product.findByIdAndUpdate(line.product._id, updateDoc, {
          new: true,
          session,
        });

        const newStock = Number(updatedProduct.stockQty.toFixed(3));
        const previousStock = Number((newStock - line.quantity).toFixed(3));

        const [purchaseItem] = await PurchaseItem.create(
          [
            {
              purchase: purchase._id,
              product: line.product._id,
              productSnapshot: {
                name: line.product.name,
                sku: line.product.sku,
                hsnCode: line.product.hsnCode || '',
                unit: line.product.unit,
              },
              quantity: line.quantity,
              purchasePricePaise: line.unitPricePaise,
              discountPaise: line.discountPaise,
              taxableAmountPaise: line.taxableAmountPaise,
              gstRate: line.gstRate,
              cgstPaise: line.cgstPaise,
              sgstPaise: line.sgstPaise,
              igstPaise: line.igstPaise,
              totalPaise: line.totalPaise,
            },
          ],
          { session }
        );
        createdItems.push(purchaseItem);

        await StockMovement.create(
          [
            {
              product: line.product._id,
              type: 'IN',
              reason: 'PURCHASE',
              quantityDelta: line.quantity,
              previousStock,
              newStock,
              referenceModel: 'Purchase',
              referenceId: purchase._id,
              referenceNumber: purchaseNumber,
              notes: `Purchased from ${supplier.name} (Bill: ${payload.supplierInvoiceNumber})`,
              createdBy: userId,
            },
          ],
          { session }
        );
      }

      if (paidAmountPaise > 0) {
        const spCount = await SupplierPayment.countDocuments().session(session);
        const paymentNumber = `SP-${String(spCount + 1).padStart(5, '0')}`;
        await SupplierPayment.create(
          [
            {
              paymentNumber,
              supplier: supplier._id,
              purchase: purchase._id,
              paymentDate: purchaseDate,
              amountPaise: paidAmountPaise,
              paymentMethod:
                payload.paymentMethod === 'CREDIT' ? 'CASH' : payload.paymentMethod,
              referenceNumber: payload.referenceNumber || '',
              notes: `Initial payment for ${purchaseNumber}`,
              allocations: [
                {
                  purchase: purchase._id,
                  purchaseNumber,
                  allocatedPaise: paidAmountPaise,
                },
              ],
            },
          ],
          { session }
        );
      }

      await Supplier.findByIdAndUpdate(
        supplier._id,
        { $inc: { outstandingBalancePaise: dueAmountPaise } },
        { session }
      );

      await recordAuditLog(
        {
          actor: userId,
          action: 'PURCHASE_CREATED',
          entityType: 'Purchase',
          entityId: purchase._id,
          summary: `Recorded purchase ${purchaseNumber} from ${supplier.name} (Total: ₹${(
            docTotals.grandTotalPaise / 100
          ).toFixed(2)})`,
          ipAddress,
        },
        session
      );

      createdPurchase = purchase;
    });
  } finally {
    await session.endSession();
  }

  return {
    purchase: createdPurchase.toObject(),
    items: createdItems.map((i) => i.toObject()),
  };
}

export async function listPurchases({
  supplierId = '',
  paymentStatus = '',
  search = '',
  startDate = '',
  endDate = '',
  page = 1,
  limit = 25,
} = {}) {
  const filter = {};
  if (supplierId) filter.supplier = supplierId;
  if (paymentStatus) filter.paymentStatus = paymentStatus;

  if (startDate || endDate) {
    filter.purchaseDate = {};
    if (startDate) filter.purchaseDate.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.purchaseDate.$lte = end;
    }
  }

  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ purchaseNumber: regex }, { supplierInvoiceNumber: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    Purchase.find(filter)
      .populate('supplier', 'name mobile')
      .sort({ purchaseDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Purchase.countDocuments(filter),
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

export async function getPurchaseDetails(id) {
  const purchase = await Purchase.findById(id).populate('supplier').lean();
  if (!purchase) {
    throw new ApiError(404, 'Purchase record not found');
  }
  const items = await PurchaseItem.find({ purchase: id }).lean();
  return { purchase, items };
}
