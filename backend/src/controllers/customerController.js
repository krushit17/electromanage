import { asyncHandler } from '../utils/asyncHandler.js';
import {
  listCustomers,
  createCustomer,
  updateCustomer,
  getCustomerDetails,
  getCustomerLedger,
} from '../services/customerService.js';

export const getCustomers = asyncHandler(async (req, res) => {
  const data = await listCustomers({
    search: req.query.search || '',
    hasOutstanding: req.query.hasOutstanding === 'true',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});

export const getCustomer = asyncHandler(async (req, res) => {
  const data = await getCustomerDetails(req.params.id);
  res.status(200).json({ success: true, data });
});

export const getLedger = asyncHandler(async (req, res) => {
  const data = await getCustomerLedger(req.params.id, {
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });
  res.status(200).json({ success: true, data });
});

export const postCustomer = asyncHandler(async (req, res) => {
  const customer = await createCustomer(req.body, req.user._id, req.ip);
  res.status(201).json({ success: true, message: 'Customer created', data: customer });
});

export const putCustomer = asyncHandler(async (req, res) => {
  const customer = await updateCustomer(req.params.id, req.body, req.user._id, req.ip);
  res.status(200).json({ success: true, message: 'Customer updated', data: customer });
});
