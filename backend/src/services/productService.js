import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { SaleItem } from '../models/SaleItem.js';
import { PurchaseItem } from '../models/PurchaseItem.js';
import { StockMovement } from '../models/StockMovement.js';
import { Return } from '../models/Return.js';
import { ApiError } from '../utils/ApiError.js';
import { rupeesToPaise } from '../utils/money.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export async function listProducts({
  search = '',
  category = '',
  lowStock = false,
  outOfStock = false,
  includeArchived = false,
  page = 1,
  limit = 25,
} = {}) {
  const filter = {};
  if (!includeArchived) {
    filter.isArchived = false;
  }
  if (category) {
    filter.category = category;
  }
  if (lowStock) {
    filter.$expr = { $lte: ['$stockQty', '$minStockLevel'] };
  }
  if (outOfStock) {
    filter.stockQty = { $lte: 0 };
  }
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { sku: regex }, { brand: regex }, { hsnCode: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    Product.find(filter)
      .populate('category', 'name')
      .sort({ updatedAt: -1, name: 1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Product.countDocuments(filter),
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

export async function getProductById(id) {
  const product = await Product.findById(id).populate('category', 'name').lean();
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  const recentMovements = await StockMovement.find({ product: id })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  return { product, recentMovements };
}

export async function createProduct(data, userId, ipAddress) {
  const category = await Category.findById(data.category);
  if (!category) {
    throw new ApiError(400, 'Selected category does not exist');
  }

  const normalizedSku = data.sku.trim().toUpperCase();
  const existingSku = await Product.findOne({ sku: normalizedSku });
  if (existingSku) {
    throw new ApiError(409, `SKU "${normalizedSku}" already exists`);
  }

  const session = await mongoose.startSession();
  let createdProduct;
  try {
    await session.withTransaction(async () => {
      const initialQty = Number(data.stockQty || 0);
      const [product] = await Product.create(
        [
          {
            name: data.name,
            sku: normalizedSku,
            hsnCode: data.hsnCode || '',
            category: data.category,
            brand: data.brand || '',
            description: data.description || '',
            imageUrl: data.imageUrl || '',
            purchasePricePaise: rupeesToPaise(data.purchasePrice),
            sellingPricePaise: rupeesToPaise(data.sellingPrice),
            gstRate: Number(data.gstRate),
            unit: data.unit,
            stockQty: initialQty,
            minStockLevel: Number(data.minStockLevel ?? 5),
          },
        ],
        { session }
      );

      if (initialQty > 0) {
        await StockMovement.create(
          [
            {
              product: product._id,
              type: 'IN',
              reason: 'OPENING_STOCK',
              quantityDelta: initialQty,
              previousStock: 0,
              newStock: initialQty,
              referenceModel: 'Product',
              referenceId: product._id,
              referenceNumber: product.sku,
              notes: 'Initial opening stock on product creation',
              createdBy: userId,
            },
          ],
          { session }
        );
      }

      await recordAuditLog(
        {
          actor: userId,
          action: 'PRODUCT_CREATED',
          entityType: 'Product',
          entityId: product._id,
          summary: `Created product "${product.name}" (${product.sku})`,
          metadata: { stockQty: initialQty, unit: product.unit },
          ipAddress,
        },
        session
      );

      createdProduct = product;
    });
  } finally {
    await session.endSession();
  }

  return Product.findById(createdProduct._id).populate('category', 'name').lean();
}

export async function updateProduct(id, data, userId, ipAddress) {
  const product = await Product.findById(id);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  if (data.category !== undefined) {
    const category = await Category.findById(data.category);
    if (!category) {
      throw new ApiError(400, 'Selected category does not exist');
    }
    product.category = data.category;
  }

  if (data.sku !== undefined) {
    const normalizedSku = data.sku.trim().toUpperCase();
    const dup = await Product.findOne({ sku: normalizedSku, _id: { $ne: id } });
    if (dup) {
      throw new ApiError(409, `SKU "${normalizedSku}" is already used by another product`);
    }
    product.sku = normalizedSku;
  }

  if (data.name !== undefined) product.name = data.name;
  if (data.hsnCode !== undefined) product.hsnCode = data.hsnCode;
  if (data.brand !== undefined) product.brand = data.brand;
  if (data.description !== undefined) product.description = data.description;
  if (data.imageUrl !== undefined) product.imageUrl = data.imageUrl;
  if (data.purchasePrice !== undefined) {
    product.purchasePricePaise = rupeesToPaise(data.purchasePrice);
  }
  if (data.sellingPrice !== undefined) {
    product.sellingPricePaise = rupeesToPaise(data.sellingPrice);
  }
  if (data.gstRate !== undefined) product.gstRate = Number(data.gstRate);
  if (data.unit !== undefined) product.unit = data.unit;
  if (data.minStockLevel !== undefined) product.minStockLevel = Number(data.minStockLevel);
  if (data.isArchived !== undefined) product.isArchived = data.isArchived;

  await product.save();

  await recordAuditLog({
    actor: userId,
    action: 'PRODUCT_UPDATED',
    entityType: 'Product',
    entityId: product._id,
    summary: `Updated product "${product.name}" (${product.sku})`,
    ipAddress,
  });

  return Product.findById(product._id).populate('category', 'name').lean();
}

export async function deleteOrArchiveProduct(id, userId, ipAddress) {
  const product = await Product.findById(id);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  const [saleRefs, purchaseRefs, movementRefs, returnRefs] = await Promise.all([
    SaleItem.exists({ product: id }),
    PurchaseItem.exists({ product: id }),
    StockMovement.exists({ product: id }),
    Return.exists({
      $or: [{ 'returnedItems.product': id }, { 'exchangeItems.product': id }],
    }),
  ]);

  const hasTransactions = Boolean(saleRefs || purchaseRefs || movementRefs || returnRefs);

  if (hasTransactions) {
    product.isArchived = true;
    await product.save();

    await recordAuditLog({
      actor: userId,
      action: 'PRODUCT_ARCHIVED',
      entityType: 'Product',
      entityId: product._id,
      summary: `Archived product "${product.name}" (${product.sku}) because it is linked to transactions`,
      ipAddress,
    });

    return {
      archived: true,
      deleted: false,
      message: 'Product is linked to transaction/stock history and has been safely archived.',
      product,
    };
  }

  await Product.deleteOne({ _id: id });

  await recordAuditLog({
    actor: userId,
    action: 'PRODUCT_DELETED',
    entityType: 'Product',
    entityId: product._id,
    summary: `Deleted unused product "${product.name}" (${product.sku})`,
    ipAddress,
  });

  return {
    archived: false,
    deleted: true,
    message: 'Product permanently deleted.',
  };
}
