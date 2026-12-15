import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getStockOverview,
  adjustStock,
  listStockMovements,
} from '../services/stockService.js';

export const getStock = asyncHandler(async (req, res) => {
  const data = await getStockOverview({
    search: req.query.search || '',
    filterType: req.query.filterType || 'all',
    category: req.query.category || '',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});

export const postStockAdjust = asyncHandler(async (req, res) => {
  const data = await adjustStock(req.body, req.user._id, req.ip);
  res.status(200).json({ success: true, message: 'Stock adjusted successfully', data });
});

export const getStockMovements = asyncHandler(async (req, res) => {
  const data = await listStockMovements({
    productId: req.query.productId || '',
    type: req.query.type || '',
    reason: req.query.reason || '',
    startDate: req.query.startDate || '',
    endDate: req.query.endDate || '',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});
