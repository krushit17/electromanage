import mongoose from 'mongoose';
import { Sale } from '../models/Sale.js';
import { SaleItem } from '../models/SaleItem.js';
import { Product } from '../models/Product.js';
import { Customer } from '../models/Customer.js';
import { Payment } from '../models/Payment.js';
import { StockMovement } from '../models/StockMovement.js';
import { ApiError } from '../utils/ApiError.js';
import { rupeesToPaise } from '../utils/money.js';
import { calculateDocumentTotals, determineTaxType } from '../utils/gstCalculator.js';
import { generateNextNumber, getOrCreateSettings } from '../utils/sequenceGenerator.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export async function createSale(payload, userId, ipAddress) {
  // Idempotency guard against accidental double-submission
  if (payload.idempotencyKey) {
    const existingSale = await Sale.findOne({ idempotencyKey: payload.idempotencyKey }).lean();
    if (existingSale) {
      const existingItems = await SaleItem.find({ sale: existingSale._id }).lean();
      return { sale: existingSale, items: existingItems, duplicate: true };
    }
  }

  const session = await mongoose.startSession();
  let createdSale;
  let createdItems = [];

  try {
    await session.withTransaction(async () => {
      const settings = await getOrCreateSettings(session);
      const customer = await Customer.findById(payload.customerId).session(session);
      if (!customer) {
        throw new ApiError(404, 'Selected customer not found');
      }

      // Fetch and validate all products
      const productIds = payload.items.map((i) => i.productId);
      const products = await Product.find({ _id: { $in: productIds } }).session(session);
      const productMap = new Map(products.map((p) => [p._id.toString(), p]));

      const taxType =
        payload.taxType ||
        determineTaxType(
          settings.stateCode,
          customer.stateCode,
          settings.gstConfig?.defaultTaxType || 'INTRA_STATE'
        );

      const lineInputs = payload.items.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) {
          throw new ApiError(404, `Product not found: ${item.productId}`);
        }
        if (product.isArchived) {
          throw new ApiError(400, `Product "${product.name}" is archived and cannot be sold`);
        }
        const unitPricePaise =
          item.unitPrice !== undefined
            ? rupeesToPaise(item.unitPrice)
            : product.sellingPricePaise;
        return {
          product,
          quantity: Number(item.quantity),
          unitPricePaise,
          discountPaise: rupeesToPaise(item.discount || 0),
          gstRate: product.gstRate,
        };
      });

      const docTotals = calculateDocumentTotals({
        items: lineInputs,
        extraDiscountPaise: rupeesToPaise(payload.extraDiscount || 0),
        taxType,
        gstEnabled: settings.gstConfig?.enableGst !== false,
        priceInclusiveOfGst: settings.gstConfig?.priceInclusiveOfGst === true,
        applyRoundOff: Boolean(payload.applyRoundOff),
      });

      const cashPaidPaise = rupeesToPaise(payload.cashPaid || 0);
      const upiPaidPaise = rupeesToPaise(payload.upiPaid || 0);
      const advanceAdjustedPaise = rupeesToPaise(payload.advanceAmount || 0);
      const paidAmountPaise = cashPaidPaise + upiPaidPaise + advanceAdjustedPaise;

      if (paidAmountPaise > docTotals.grandTotalPaise) {
        throw new ApiError(
          400,
          'Total paid & advance adjusted cannot exceed the invoice grand total. Use Receive Payment for excess advance.'
        );
      }

      if (advanceAdjustedPaise > customer.advanceBalancePaise) {
        throw new ApiError(
          400,
          `Requested advance adjustment exceeds customer's available advance balance`
        );
      }

      const dueAmountPaise = docTotals.grandTotalPaise - paidAmountPaise;
      const paymentStatus =
        dueAmountPaise === 0 ? 'PAID' : paidAmountPaise > 0 ? 'PARTIAL' : 'UNPAID';

      const methodsUsed = [
        cashPaidPaise > 0 ? 'CASH' : null,
        upiPaidPaise > 0 ? 'UPI' : null,
        advanceAdjustedPaise > 0 ? 'ADVANCE' : null,
        dueAmountPaise > 0 ? 'CREDIT' : null,
      ].filter(Boolean);

      const paymentSummary = methodsUsed.length === 1 ? methodsUsed[0] : 'MIXED';

      const invoiceNumber = await generateNextNumber('invoice', session);
      const invoiceDate = payload.invoiceDate ? new Date(payload.invoiceDate) : new Date();

      const [sale] = await Sale.create(
        [
          {
            invoiceNumber,
            idempotencyKey: payload.idempotencyKey || undefined,
            invoiceDate,
            customer: customer._id,
            customerSnapshot: {
              name: customer.name,
              mobile: customer.mobile,
              address: customer.address || '',
              gstin: customer.gstin || '',
              stateCode: customer.stateCode || '',
            },
            taxType,
            gstEnabled: settings.gstConfig?.enableGst !== false,
            subtotalPaise: docTotals.subtotalPaise,
            discountPaise: docTotals.discountPaise,
            taxableAmountPaise: docTotals.taxableAmountPaise,
            cgstPaise: docTotals.cgstPaise,
            sgstPaise: docTotals.sgstPaise,
            igstPaise: docTotals.igstPaise,
            totalTaxPaise: docTotals.totalTaxPaise,
            roundOffPaise: docTotals.roundOffPaise,
            grandTotalPaise: docTotals.grandTotalPaise,
            cashPaidPaise,
            upiPaidPaise,
            advanceAdjustedPaise,
            paidAmountPaise,
            dueAmountPaise,
            paymentStatus,
            paymentSummary,
            status: 'COMPLETED',
            notes: payload.notes || settings.defaultInvoiceNotes || '',
          },
        ],
        { session }
      );

      // Deduct stock atomically and create SaleItem + StockMovement records
      for (const line of docTotals.lines) {
        const productQuery = settings.allowNegativeStockOverride
          ? { _id: line.product._id }
          : { _id: line.product._id, stockQty: { $gte: line.quantity } };

        const updatedProduct = await Product.findOneAndUpdate(
          productQuery,
          { $inc: { stockQty: -line.quantity } },
          { new: true, session }
        );

        if (!updatedProduct) {
          throw new ApiError(
            400,
            `Insufficient stock for "${line.product.name}" (available: ${line.product.stockQty} ${line.product.unit}, requested: ${line.quantity})`
          );
        }

        const newStock = Number(updatedProduct.stockQty.toFixed(3));
        const previousStock = Number((newStock + line.quantity).toFixed(3));

        const [saleItem] = await SaleItem.create(
          [
            {
              sale: sale._id,
              product: line.product._id,
              productSnapshot: {
                name: line.product.name,
                sku: line.product.sku,
                hsnCode: line.product.hsnCode || '',
                unit: line.product.unit,
                purchasePricePaise: line.product.purchasePricePaise,
              },
              quantity: line.quantity,
              unitPricePaise: line.unitPricePaise,
              discountPaise: line.discountPaise,
              taxableAmountPaise: line.taxableAmountPaise,
              gstRate: line.gstRate,
              cgstRate: line.cgstRate,
              sgstRate: line.sgstRate,
              igstRate: line.igstRate,
              cgstPaise: line.cgstPaise,
              sgstPaise: line.sgstPaise,
              igstPaise: line.igstPaise,
              totalPaise: line.totalPaise,
            },
          ],
          { session }
        );
        createdItems.push(saleItem);

        await StockMovement.create(
          [
            {
              product: line.product._id,
              type: 'OUT',
              reason: 'SALE',
              quantityDelta: -line.quantity,
              previousStock,
              newStock,
              referenceModel: 'Sale',
              referenceId: sale._id,
              referenceNumber: invoiceNumber,
              notes: `Sold to ${customer.name}`,
              createdBy: userId,
            },
          ],
          { session }
        );
      }

      // Record POS Cash/UPI payment receipt if cash or UPI was collected at billing
      const directCollectionPaise = cashPaidPaise + upiPaidPaise;
      if (directCollectionPaise > 0) {
        const receiptNumber = await generateNextNumber('receipt', session);
        const posMethod =
          cashPaidPaise > 0 && upiPaidPaise > 0
            ? 'MIXED'
            : cashPaidPaise > 0
              ? 'CASH'
              : 'UPI';

        await Payment.create(
          [
            {
              receiptNumber,
              customer: customer._id,
              paymentDate: invoiceDate,
              amountPaise: directCollectionPaise,
              paymentMethod: posMethod,
              cashAmountPaise: cashPaidPaise,
              upiAmountPaise: upiPaidPaise,
              referenceNumber: payload.upiReference || '',
              notes: `Payment collected at POS for ${invoiceNumber}`,
              allocations: [
                {
                  sale: sale._id,
                  invoiceNumber,
                  allocatedPaise: directCollectionPaise,
                },
              ],
              source: 'POS_SALE',
              linkedSale: sale._id,
            },
          ],
          { session }
        );
      }

      // Atomically update customer advance & outstanding balance
      await Customer.findByIdAndUpdate(
        customer._id,
        {
          $inc: {
            advanceBalancePaise: -advanceAdjustedPaise,
            outstandingBalancePaise: dueAmountPaise,
          },
        },
        { session }
      );

      await recordAuditLog(
        {
          actor: userId,
          action: 'SALE_CREATED',
          entityType: 'Sale',
          entityId: sale._id,
          summary: `Created invoice ${invoiceNumber} for ${customer.name} (Total: ₹${(
            docTotals.grandTotalPaise / 100
          ).toFixed(2)}, Due: ₹${(dueAmountPaise / 100).toFixed(2)})`,
          metadata: {
            invoiceNumber,
            grandTotalPaise: docTotals.grandTotalPaise,
            dueAmountPaise,
          },
          ipAddress,
        },
        session
      );

      createdSale = sale;
    });
  } finally {
    await session.endSession();
  }

  return {
    sale: createdSale.toObject(),
    items: createdItems.map((i) => i.toObject()),
    duplicate: false,
  };
}

export async function listSales({
  search = '',
  paymentStatus = '',
  paymentMethod = '',
  status = '',
  startDate = '',
  endDate = '',
  customerId = '',
  page = 1,
  limit = 25,
} = {}) {
  const filter = {};
  if (customerId) filter.customer = customerId;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (status) filter.status = status;

  if (paymentMethod) {
    if (paymentMethod === 'CASH') filter.cashPaidPaise = { $gt: 0 };
    else if (paymentMethod === 'UPI') filter.upiPaidPaise = { $gt: 0 };
    else if (paymentMethod === 'CREDIT') filter.dueAmountPaise = { $gt: 0 };
    else if (paymentMethod === 'ADVANCE') filter.advanceAdjustedPaise = { $gt: 0 };
  }

  if (startDate || endDate) {
    filter.invoiceDate = {};
    if (startDate) filter.invoiceDate.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.invoiceDate.$lte = end;
    }
  }

  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { invoiceNumber: regex },
      { 'customerSnapshot.name': regex },
      { 'customerSnapshot.mobile': regex },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    Sale.find(filter).sort({ invoiceDate: -1, createdAt: -1 }).skip(skip).limit(limitNum).lean(),
    Sale.countDocuments(filter),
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

export async function getSaleDetails(id) {
  const sale = await Sale.findById(id).populate('customer', 'name mobile address gstin stateCode').lean();
  if (!sale) {
    throw new ApiError(404, 'Invoice not found');
  }

  const [items, payments] = await Promise.all([
    SaleItem.find({ sale: id }).lean(),
    Payment.find({
      $or: [{ linkedSale: id }, { 'allocations.sale': id }],
    })
      .sort({ paymentDate: -1 })
      .lean(),
  ]);

  return { sale, items, payments };
}

export async function cancelSale(id, reason, userId, ipAddress) {
  const session = await mongoose.startSession();
  let updatedSale;

  try {
    await session.withTransaction(async () => {
      const sale = await Sale.findById(id).session(session);
      if (!sale) {
        throw new ApiError(404, 'Invoice not found');
      }
      if (sale.status === 'CANCELLED') {
        throw new ApiError(400, 'This invoice is already cancelled');
      }
      if (sale.status === 'PARTIALLY_RETURNED' || sale.status === 'RETURNED') {
        throw new ApiError(
          400,
          'Invoices with processed returns cannot be cancelled directly'
        );
      }

      const items = await SaleItem.find({ sale: sale._id }).session(session);
      for (const item of items) {
        const qtyToRestore = item.quantity - (item.returnedQty || 0);
        if (qtyToRestore > 0) {
          const updatedProduct = await Product.findByIdAndUpdate(
            item.product,
            { $inc: { stockQty: qtyToRestore } },
            { new: true, session }
          );
          if (updatedProduct) {
            const newStock = Number(updatedProduct.stockQty.toFixed(3));
            const previousStock = Number((newStock - qtyToRestore).toFixed(3));
            await StockMovement.create(
              [
                {
                  product: item.product,
                  type: 'IN',
                  reason: 'SALE_CANCELLATION',
                  quantityDelta: qtyToRestore,
                  previousStock,
                  newStock,
                  referenceModel: 'Sale',
                  referenceId: sale._id,
                  referenceNumber: sale.invoiceNumber,
                  notes: `Stock restored on invoice cancellation: ${reason}`,
                  createdBy: userId,
                },
              ],
              { session }
            );
          }
        }
      }

      const customer = await Customer.findById(sale.customer).session(session);
      if (customer) {
        const newOutstanding = Math.max(0, customer.outstandingBalancePaise - sale.dueAmountPaise);
        const creditToAdvance = sale.paidAmountPaise;
        customer.outstandingBalancePaise = newOutstanding;
        customer.advanceBalancePaise += creditToAdvance;
        await customer.save({ session });
      }

      sale.status = 'CANCELLED';
      sale.cancellationReason = reason;
      sale.cancelledAt = new Date();
      sale.dueAmountPaise = 0;
      await sale.save({ session });

      await recordAuditLog(
        {
          actor: userId,
          action: 'SALE_CANCELLED',
          entityType: 'Sale',
          entityId: sale._id,
          summary: `Cancelled invoice ${sale.invoiceNumber}: ${reason}`,
          ipAddress,
        },
        session
      );

      updatedSale = sale;
    });
  } finally {
    await session.endSession();
  }

  return updatedSale.toObject();
}
