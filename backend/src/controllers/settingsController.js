import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getShopSettings,
  updateShopSettings,
  listAuditLogs,
  exportShopBackup,
} from '../services/settingsService.js';
import { ApiError } from '../utils/ApiError.js';

export const getSettings = asyncHandler(async (_req, res) => {
  const data = await getShopSettings();
  res.status(200).json({ success: true, data });
});

export const putSettings = asyncHandler(async (req, res) => {
  const data = await updateShopSettings(req.body, req.user._id, req.ip);
  res.status(200).json({ success: true, message: 'Shop settings updated', data });
});

export const uploadShopLogo = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'No logo image uploaded');
  }
  const logoUrl = `/uploads/${req.file.filename}`;
  const data = await updateShopSettings({ logoUrl }, req.user._id, req.ip);
  res.status(200).json({ success: true, message: 'Logo uploaded', data });
});

export const getAuditLogs = asyncHandler(async (req, res) => {
  const data = await listAuditLogs({
    action: req.query.action || '',
    entityType: req.query.entityType || '',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});

export const downloadBackup = asyncHandler(async (req, res) => {
  const backup = await exportShopBackup(req.user._id, req.ip);
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="ElectroManage-Backup-${stamp}.json"`
  );
  res.send(JSON.stringify(backup, null, 2));
});
