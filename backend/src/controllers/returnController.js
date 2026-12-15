import { asyncHandler } from '../utils/asyncHandler.js';
import { processReturnOrExchange, listReturns } from '../services/returnService.js';

export const getReturns = asyncHandler(async (req, res) => {
  const data = await listReturns({
    search: req.query.search || '',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});

export const postReturn = asyncHandler(async (req, res) => {
  const ret = await processReturnOrExchange(req.body, req.user._id, req.ip);
  res.status(201).json({
    success: true,
    message: `Return ${ret.returnNumber} processed successfully`,
    data: ret,
  });
});
