import { asyncHandler } from '../utils/asyncHandler.js';
import { listExpenses, createExpense, updateExpense } from '../services/expenseService.js';

export const getExpenses = asyncHandler(async (req, res) => {
  const data = await listExpenses({
    category: req.query.category || '',
    paymentMethod: req.query.paymentMethod || '',
    search: req.query.search || '',
    startDate: req.query.startDate || '',
    endDate: req.query.endDate || '',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});

export const postExpense = asyncHandler(async (req, res) => {
  const expense = await createExpense(req.body, req.user._id, req.ip);
  res.status(201).json({ success: true, message: 'Expense recorded', data: expense });
});

export const putExpense = asyncHandler(async (req, res) => {
  const expense = await updateExpense(req.params.id, req.body, req.user._id, req.ip);
  res.status(200).json({ success: true, message: 'Expense updated', data: expense });
});
