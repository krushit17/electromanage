import { asyncHandler } from '../utils/asyncHandler.js';
import {
  listSuppliers,
  createSupplier,
  updateSupplier,
  getSupplierDetails,
  recordSupplierPayment,
} from '../services/supplierService.js';

export const getSuppliers = asyncHandler(async (req, res) => {
  const data = await listSuppliers({
    search: req.query.search || '',
    hasOutstanding: req.query.hasOutstanding === 'true',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});

export const getSupplier = asyncHandler(async (req, res) => {
  const data = await getSupplierDetails(req.params.id);
  res.status(200).json({ success: true, data });
});

export const postSupplier = asyncHandler(async (req, res) => {
  const supplier = await createSupplier(req.body, req.user._id, req.ip);
  res.status(201).json({ success: true, message: 'Supplier created', data: supplier });
});

export const putSupplier = asyncHandler(async (req, res) => {
  const supplier = await updateSupplier(req.params.id, req.body, req.user._id, req.ip);
  res.status(200).json({ success: true, message: 'Supplier updated', data: supplier });
});

export const postSupplierPayment = asyncHandler(async (req, res) => {
  const result = await recordSupplierPayment(req.params.id, req.body, req.user._id, req.ip);
  res.status(201).json({ success: true, message: 'Supplier payment recorded', data: result });
});
