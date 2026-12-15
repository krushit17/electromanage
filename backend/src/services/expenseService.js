import { Expense, EXPENSE_CATEGORIES } from '../models/Expense.js';
import { ApiError } from '../utils/ApiError.js';
import { rupeesToPaise } from '../utils/money.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export async function listExpenses({
  category = '',
  paymentMethod = '',
  search = '',
  startDate = '',
  endDate = '',
  page = 1,
  limit = 25,
} = {}) {
  const filter = {};
  if (category) filter.category = category;
  if (paymentMethod) filter.paymentMethod = paymentMethod;

  if (startDate || endDate) {
    filter.expenseDate = {};
    if (startDate) filter.expenseDate.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.expenseDate.$lte = end;
    }
  }

  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { description: regex }, { category: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [items, total, agg] = await Promise.all([
    Expense.find(filter)
      .sort({ expenseDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Expense.countDocuments(filter),
    Expense.aggregate([
      { $match: filter },
      { $group: { _id: null, totalAmountPaise: { $sum: '$amountPaise' } } },
    ]),
  ]);

  return {
    items,
    categories: EXPENSE_CATEGORIES,
    totalAmountPaise: agg[0]?.totalAmountPaise || 0,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum) || 1,
    },
  };
}

export async function createExpense(data, userId, ipAddress) {
  const amountPaise = rupeesToPaise(data.amount);
  const expense = await Expense.create({
    title: data.title,
    category: data.category,
    amountPaise,
    paymentMethod: data.paymentMethod,
    expenseDate: data.expenseDate ? new Date(data.expenseDate) : new Date(),
    referenceNumber: data.referenceNumber || '',
    description: data.description || '',
  });

  await recordAuditLog({
    actor: userId,
    action: 'EXPENSE_CREATED',
    entityType: 'Expense',
    entityId: expense._id,
    summary: `Recorded expense "${expense.title}" (₹${(amountPaise / 100).toFixed(2)})`,
    ipAddress,
  });

  return expense.toObject();
}

export async function updateExpense(id, data, userId, ipAddress) {
  const expense = await Expense.findById(id);
  if (!expense) {
    throw new ApiError(404, 'Expense not found');
  }

  if (data.title !== undefined) expense.title = data.title;
  if (data.category !== undefined) expense.category = data.category;
  if (data.amount !== undefined) expense.amountPaise = rupeesToPaise(data.amount);
  if (data.paymentMethod !== undefined) expense.paymentMethod = data.paymentMethod;
  if (data.expenseDate !== undefined) expense.expenseDate = new Date(data.expenseDate);
  if (data.referenceNumber !== undefined) expense.referenceNumber = data.referenceNumber;
  if (data.description !== undefined) expense.description = data.description;

  await expense.save();

  await recordAuditLog({
    actor: userId,
    action: 'EXPENSE_UPDATED',
    entityType: 'Expense',
    entityId: expense._id,
    summary: `Updated expense "${expense.title}"`,
    ipAddress,
  });

  return expense.toObject();
}
