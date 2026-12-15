import mongoose from 'mongoose';
import { Return } from '../models/Return.js';
import { Sale } from '../models/Sale.js';
import { SaleItem } from '../models/SaleItem.js';
import { Product } from '../models/Product.js';
import { Customer } from '../models/Customer.js';
import { StockMovement } from '../models/StockMovement.js';
import { ApiError } from '../utils/ApiError.js';
import { rupeesToPaise } from '../utils/money.js';
import { calculateLineTotals } from '../utils/gstCalculator.js';
import { generateNextNumber, getOrCreateSettings } from '../utils/sequenceGenerator.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export async function processReturnOrExchange(payload, userId, ipAddress) {
  const session = await mongoose.startSession();
  let createdReturn;

  try {
    await session.withTransaction(async () => {
      const settings = await getOrCreateSettings(session);
      const sale = await Sale.findById(payload.originalSaleId).session(session);
      if (!sale) {
        throw new ApiError(404, 'Original invoice not found');
      }
      if (sale.status === 'CANCELLED') {
        throw new ApiError(400, 'Cannot process return for a cancelled invoice');
      }

      const customer = await Customer.findById(sale.customer).session(session);
      if (!customer) {
        throw new ApiError(404, 'Customer not found');
      }

      const returnNumber = await generateNextNumber('return', session);
      const saleItems = await SaleItem.find({ sale: sale._id }).session(session);
      const saleItemMap = new Map(saleItems.map((si) => [si._id.toString(), si]));

      // 1. Validate & process returned items (restore stock)
      const returnedItemsDocs = [];
      let totalReturnValuePaise = 0;

      for (const reqRet of payload.returnedItems) {
        const saleItem = saleItemMap.get(reqRet.saleItemId);
        if (!saleItem) {
          throw new ApiError(404, `Sale item ${reqRet.saleItemId} does not belong to this invoice`);
        }

        const returnQty = Number(reqRet.quantity);
        const remainingReturnable = Number((saleItem.quantity - saleItem.returnedQty).toFixed(3));
        if (returnQty > remainingReturnable) {
          throw new ApiError(
            400,
            `Cannot return ${returnQty} of "${saleItem.productSnapshot.name}" (max returnable: ${remainingReturnable})`
          );
        }

        // Exact proportional refund value
        const refundAmountPaise =
          returnQty === saleItem.quantity
            ? saleItem.totalPaise
            : Math.round((saleItem.totalPaise * returnQty) / saleItem.quantity);

        saleItem.returnedQty = Number((saleItem.returnedQty + returnQty).toFixed(3));
        await saleItem.save({ session });

        const updatedProduct = await Product.findByIdAndUpdate(
          saleItem.product,
          { $inc: { stockQty: returnQty } },
          { new: true, session }
        );

        if (updatedProduct) {
          const newStock = Number(updatedProduct.stockQty.toFixed(3));
          const previousStock = Number((newStock - returnQty).toFixed(3));
          await StockMovement.create(
            [
              {
                product: saleItem.product,
                type: 'IN',
                reason: 'RETURN_IN',
                quantityDelta: returnQty,
                previousStock,
                newStock,
                referenceModel: 'Return',
                referenceId: sale._id,
                referenceNumber: returnNumber,
                notes: `Returned from invoice ${sale.invoiceNumber}: ${payload.reason}`,
                createdBy: userId,
              },
            ],
            { session }
          );
        }

        returnedItemsDocs.push({
          saleItem: saleItem._id,
          product: saleItem.product,
          productName: saleItem.productSnapshot.name,
          sku: saleItem.productSnapshot.sku,
          unit: saleItem.productSnapshot.unit,
          quantity: returnQty,
          unitPricePaise: saleItem.unitPricePaise,
          gstRate: saleItem.gstRate,
          refundAmountPaise,
        });
        totalReturnValuePaise += refundAmountPaise;
      }

      // 2. Process exchange items if any (deduct stock)
      const exchangeItemsDocs = [];
      let totalExchangeValuePaise = 0;

      for (const reqEx of payload.exchangeItems || []) {
        const product = await Product.findById(reqEx.productId).session(session);
        if (!product) {
          throw new ApiError(404, `Exchange product not found: ${reqEx.productId}`);
        }
        if (product.isArchived) {
          throw new ApiError(400, `Exchange product "${product.name}" is archived`);
        }

        const exQty = Number(reqEx.quantity);
        const productQuery = settings.allowNegativeStockOverride
          ? { _id: product._id }
          : { _id: product._id, stockQty: { $gte: exQty } };

        const updatedProduct = await Product.findOneAndUpdate(
          productQuery,
          { $inc: { stockQty: -exQty } },
          { new: true, session }
        );

        if (!updatedProduct) {
          throw new ApiError(
            400,
            `Insufficient stock for exchange item "${product.name}" (available: ${product.stockQty})`
          );
        }

        const newStock = Number(updatedProduct.stockQty.toFixed(3));
        const previousStock = Number((newStock + exQty).toFixed(3));

        await StockMovement.create(
          [
            {
              product: product._id,
              type: 'OUT',
              reason: 'EXCHANGE_OUT',
              quantityDelta: -exQty,
              previousStock,
              newStock,
              referenceModel: 'Return',
              referenceId: sale._id,
              referenceNumber: returnNumber,
              notes: `Issued as exchange on ${returnNumber} (Orig: ${sale.invoiceNumber})`,
              createdBy: userId,
            },
          ],
          { session }
        );

        const unitPricePaise =
          reqEx.unitPrice !== undefined
            ? rupeesToPaise(reqEx.unitPrice)
            : product.sellingPricePaise;

        const lineCalc = calculateLineTotals({
          quantity: exQty,
          unitPricePaise,
          gstRate: product.gstRate,
          taxType: sale.taxType,
          gstEnabled: sale.gstEnabled,
          priceInclusiveOfGst: settings.gstConfig?.priceInclusiveOfGst === true,
        });

        exchangeItemsDocs.push({
          product: product._id,
          productName: product.name,
          sku: product.sku,
          unit: product.unit,
          quantity: exQty,
          unitPricePaise,
          gstRate: lineCalc.gstRate,
          cgstPaise: lineCalc.cgstPaise,
          sgstPaise: lineCalc.sgstPaise,
          igstPaise: lineCalc.igstPaise,
          totalPaise: lineCalc.totalPaise,
        });

        totalExchangeValuePaise += lineCalc.totalPaise;
      }

      // 3. Financial settlement
      const netSettlementPaise = totalReturnValuePaise - totalExchangeValuePaise;
      let settlementType = 'EXCHANGE_EVEN';
      let cashRefundedPaise = 0;
      let upiRefundedPaise = 0;
      let creditAdjustedPaise = 0;
      let additionalCashPaidPaise = 0;
      let additionalUpiPaidPaise = 0;

      if (netSettlementPaise > 0) {
        if (payload.refundMode === 'CASH') {
          settlementType = 'CASH_REFUND';
          cashRefundedPaise = netSettlementPaise;
        } else if (payload.refundMode === 'UPI') {
          settlementType = 'UPI_REFUND';
          upiRefundedPaise = netSettlementPaise;
        } else {
          settlementType = 'CREDIT_NOTE';
          creditAdjustedPaise = netSettlementPaise;

          let creditLeft = netSettlementPaise;
          if (sale.dueAmountPaise > 0) {
            const applyToSale = Math.min(creditLeft, sale.dueAmountPaise);
            sale.dueAmountPaise -= applyToSale;
            sale.paidAmountPaise += applyToSale;
            sale.paymentStatus = sale.dueAmountPaise === 0 ? 'PAID' : 'PARTIAL';
            creditLeft -= applyToSale;
          }

          if (creditLeft > 0 && customer.outstandingBalancePaise > 0) {
            const otherUnpaid = await Sale.find({
              customer: customer._id,
              _id: { $ne: sale._id },
              status: { $ne: 'CANCELLED' },
              dueAmountPaise: { $gt: 0 },
            })
              .sort({ invoiceDate: 1 })
              .session(session);

            for (const other of otherUnpaid) {
              if (creditLeft <= 0) break;
              const apply = Math.min(creditLeft, other.dueAmountPaise);
              other.dueAmountPaise -= apply;
              other.paidAmountPaise += apply;
              other.paymentStatus = other.dueAmountPaise === 0 ? 'PAID' : 'PARTIAL';
              await other.save({ session });
              creditLeft -= apply;
            }

            if (creditLeft > 0 && customer.openingBalanceDuePaise > 0) {
              const applyOpen = Math.min(creditLeft, customer.openingBalanceDuePaise);
              customer.openingBalanceDuePaise -= applyOpen;
              creditLeft -= applyOpen;
            }
          }

          if (creditLeft > 0) {
            customer.advanceBalancePaise += creditLeft;
          }
        }
      } else if (netSettlementPaise < 0) {
        settlementType = 'ADDITIONAL_PAYMENT';
        const customerOwesPaise = Math.abs(netSettlementPaise);
        additionalCashPaidPaise = rupeesToPaise(payload.additionalCashPaid || 0);
        additionalUpiPaidPaise = rupeesToPaise(payload.additionalUpiPaid || 0);
        const totalExtraPaid = additionalCashPaidPaise + additionalUpiPaidPaise;
        if (totalExtraPaid > customerOwesPaise) {
          throw new ApiError(400, 'Additional payment exceeds exchange difference owed');
        }
        const remainingDebt = customerOwesPaise - totalExtraPaid;
        if (remainingDebt > 0) {
          sale.dueAmountPaise += remainingDebt;
          sale.paymentStatus = 'PARTIAL';
        }
      }

      // Update sale status
      const allReturned = saleItems.every((si) => si.returnedQty >= si.quantity);
      sale.status = allReturned ? 'RETURNED' : 'PARTIALLY_RETURNED';
      await sale.save({ session });

      // Recompute authoritative customer outstanding
      const unpaidAgg = await Sale.aggregate([
        {
          $match: {
            customer: customer._id,
            status: { $ne: 'CANCELLED' },
            dueAmountPaise: { $gt: 0 },
          },
        },
        { $group: { _id: null, totalDue: { $sum: '$dueAmountPaise' } } },
      ]).session(session);
      customer.outstandingBalancePaise =
        customer.openingBalanceDuePaise + (unpaidAgg[0]?.totalDue || 0);
      await customer.save({ session });

      const [retDoc] = await Return.create(
        [
          {
            returnNumber,
            originalSale: sale._id,
            customer: customer._id,
            returnDate: payload.returnDate ? new Date(payload.returnDate) : new Date(),
            reason: payload.reason,
            returnedItems: returnedItemsDocs,
            exchangeItems: exchangeItemsDocs,
            totalReturnValuePaise,
            totalExchangeValuePaise,
            netSettlementPaise,
            settlementType,
            cashRefundedPaise,
            upiRefundedPaise,
            creditAdjustedPaise,
            additionalCashPaidPaise,
            additionalUpiPaidPaise,
            notes: payload.notes || '',
          },
        ],
        { session }
      );

      await recordAuditLog(
        {
          actor: userId,
          action: 'RETURN_PROCESSED',
          entityType: 'Return',
          entityId: retDoc._id,
          summary: `Processed ${returnNumber} against ${sale.invoiceNumber} (${settlementType})`,
          ipAddress,
        },
        session
      );

      createdReturn = retDoc;
    });
  } finally {
    await session.endSession();
  }

  return createdReturn.toObject();
}

export async function listReturns({ search = '', page = 1, limit = 25 } = {}) {
  const filter = {};
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ returnNumber: regex }, { reason: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    Return.find(filter)
      .populate('originalSale', 'invoiceNumber invoiceDate')
      .populate('customer', 'name mobile')
      .sort({ returnDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Return.countDocuments(filter),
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
