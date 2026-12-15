import { asyncHandler } from '../utils/asyncHandler.js';
import { getDashboardData } from '../services/dashboardService.js';

export const getDashboard = asyncHandler(async (_req, res) => {
  const data = await getDashboardData();
  res.status(200).json({ success: true, data });
});
