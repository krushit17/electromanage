import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export async function listCategories({ search = '', includeInactive = false } = {}) {
  const filter = {};
  if (!includeInactive) {
    filter.isActive = true;
  }
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { description: regex }];
  }

  const [categories, counts] = await Promise.all([
    Category.find(filter).sort({ name: 1 }).lean(),
    Product.aggregate([
      { $match: { isArchived: false } },
      { $group: { _id: '$category', productCount: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(counts.map((c) => [c._id.toString(), c.productCount]));

  return categories.map((cat) => ({
    ...cat,
    productCount: countMap.get(cat._id.toString()) || 0,
  }));
}

export async function createCategory(data, userId, ipAddress) {
  const existing = await Category.findOne({ normalizedName: data.name.trim().toLowerCase() });
  if (existing) {
    throw new ApiError(409, `Category "${data.name}" already exists`);
  }

  const category = await Category.create(data);
  await recordAuditLog({
    actor: userId,
    action: 'CATEGORY_CREATED',
    entityType: 'Category',
    entityId: category._id,
    summary: `Created category "${category.name}"`,
    ipAddress,
  });

  return { ...category.toObject(), productCount: 0 };
}

export async function updateCategory(id, data, userId, ipAddress) {
  const category = await Category.findById(id);
  if (!category) {
    throw new ApiError(404, 'Category not found');
  }

  if (data.name !== undefined) {
    const normalized = data.name.trim().toLowerCase();
    const duplicate = await Category.findOne({ normalizedName: normalized, _id: { $ne: id } });
    if (duplicate) {
      throw new ApiError(409, `Category "${data.name}" already exists`);
    }
    category.name = data.name;
  }
  if (data.description !== undefined) category.description = data.description;
  if (data.isActive !== undefined) category.isActive = data.isActive;

  await category.save();

  const productCount = await Product.countDocuments({ category: category._id, isArchived: false });

  await recordAuditLog({
    actor: userId,
    action: 'CATEGORY_UPDATED',
    entityType: 'Category',
    entityId: category._id,
    summary: `Updated category "${category.name}"`,
    ipAddress,
  });

  return { ...category.toObject(), productCount };
}
