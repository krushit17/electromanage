import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { StockMovement } from '../models/StockMovement.js';
import { ApiError } from '../utils/ApiError.js';
import { getOrCreateSettings } from '../utils/sequenceGenerator.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export async function getStockOverview({
  search = '',
  filterType = 'all',
  category = '',
  page = 1,
  limit = 30,
} = {}) {
  const filter = { isArchived: false };
  if (category) filter.category = category;
  if (filterType === 'low') {
    filter.$expr = { $lte: ['$stockQty', '$minStockLevel'] };
  } else if (filterType === 'out') {
    filter.stockQty = { $lte: 0 };
  }
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { sku: regex }, { brand: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 30));
  const skip = (pageNum - 1) * limitNum;

  const [items, total, summaryAgg] = await Promise.all([
    Product.find(filter)
      .populate('category', 'name')
      .sort({ stockQty: 1, name: 1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Product.countDocuments(filter),
    Product.aggregate([
      { $match: { isArchived: false } },
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          lowStockCount: {
            $sum: { $cond: [{ $lte: ['$stockQty', '$minStockLevel'] }, 1, 0] },
          },
          outOfStockCount: {
            $sum: { $cond: [{ $lte: ['$stockQty', 0] }, 1, 0] },
          },
          stockValueCostPaise: {
            $sum: {
              $multiply: [
                { $max: ['$stockQty', 0] },
                '$purchasePricePaise',
              ],
            },
          },
        },
      },
    ]),
  ]);

  const summary = summaryAgg[0] || {
    totalProducts: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    stockValueCostPaise: 0,
  };

  return {
    items,
    summary: {
      totalProducts: summary.totalProducts,
      lowStockCount: summary.lowStockCount,
      outOfStockCount: summary.outOfStockCount,
      stockValueCostPaise: Math.round(summary.stockValueCostPaise || 0),
    },
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum) || 1,
    },
  };
}

export async function adjustStock(payload, userId, ipAddress) {
  const session = await mongoose.startSession();
  let updatedProduct;
  let createdMovement;

  try {
    await session.withTransaction(async () => {
      const settings = await getOrCreateSettings(session);
      const product = await Product.findById(payload.productId).session(session);
      if (!product) {
        throw new ApiError(404, 'Product not found');
      }

      const qty = Number(payload.quantity);
      const previousStock = product.stockQty;
      let delta = 0;

      if (payload.adjustmentType === 'ADD') {
        if (qty <= 0) throw new ApiError(400, 'Quantity to add must be greater than zero');
        delta = qty;
      } else if (payload.adjustmentType === 'REMOVE') {
        if (qty <= 0) throw new ApiError(400, 'Quantity to remove must be greater than zero');
        delta = -qty;
      } else if (payload.adjustmentType === 'SET') {
        delta = Number((qty - previousStock).toFixed(3));
        if (delta === 0) {
          throw new ApiError(400, 'New stock quantity matches existing stock');
        }
      }

      const targetStock = Number((previousStock + delta).toFixed(3));
      if (targetStock < 0 && !settings.allowNegativeStockOverride) {
        throw new ApiError(
          400,
          `Cannot reduce stock below zero for "${product.name}" (current: ${previousStock} ${product.unit})`
        );
      }

      product.stockQty = targetStock;
      await product.save({ session });

      const movementType =
        payload.adjustmentType === 'SET'
          ? 'ADJUSTMENT'
          : delta > 0
            ? 'IN'
            : 'OUT';

      const [movement] = await StockMovement.create(
        [
          {
            product: product._id,
            type: movementType,
            reason: 'MANUAL_ADJUSTMENT',
            quantityDelta: delta,
            previousStock,
            newStock: targetStock,
            referenceModel: 'StockAdjustment',
            referenceId: product._id,
            referenceNumber: product.sku,
            notes: payload.reason,
            createdBy: userId,
          },
        ],
        { session }
      );

      await recordAuditLog(
        {
          actor: userId,
          action: 'STOCK_ADJUSTED',
          entityType: 'Product',
          entityId: product._id,
          summary: `Adjusted stock for ${product.name} (${previousStock} -> ${targetStock} ${product.unit}): ${payload.reason}`,
          metadata: { delta, previousStock, newStock: targetStock },
          ipAddress,
        },
        session
      );

      updatedProduct = product;
      createdMovement = movement;
    });
  } finally {
    await session.endSession();
  }

  return {
    product: updatedProduct.toObject(),
    movement: createdMovement.toObject(),
  };
}

export async function listStockMovements({
  productId = '',
  type = '',
  reason = '',
  startDate = '',
  endDate = '',
  page = 1,
  limit = 30,
} = {}) {
  const filter = {};
  if (productId) filter.product = productId;
  if (type) filter.type = type;
  if (reason) filter.reason = reason;

  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 30));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    StockMovement.find(filter)
      .populate('product', 'name sku unit')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    StockMovement.countDocuments(filter),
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
