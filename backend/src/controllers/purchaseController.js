import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createPurchase,
  listPurchases,
  getPurchaseDetails,
} from '../services/purchaseService.js';

export const getPurchases = asyncHandler(async (req, res) => {
  const data = await listPurchases({
    supplierId: req.query.supplierId || '',
    paymentStatus: req.query.paymentStatus || '',
    search: req.query.search || '',
    startDate: req.query.startDate || '',
    endDate: req.query.endDate || '',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});

export const getPurchase = asyncHandler(async (req, res) => {
  const data = await getPurchaseDetails(req.params.id);
  res.status(200).json({ success: true, data });
});

export const postPurchase = asyncHandler(async (req, res) => {
  const data = await createPurchase(req.body, req.user._id, req.ip);
  res.status(201).json({ success: true, message: 'Purchase recorded and stock updated', data });
});
