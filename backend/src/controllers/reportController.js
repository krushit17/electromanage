import { asyncHandler } from '../utils/asyncHandler.js';
import {
  generateReport,
  reportToCsv,
  reportToPdfBuffer,
} from '../services/reportService.js';
import { getOrCreateSettings } from '../utils/sequenceGenerator.js';

export const getReport = asyncHandler(async (req, res) => {
  const report = await generateReport(req.params.type, {
    startDate: req.query.startDate || '',
    endDate: req.query.endDate || '',
  });
  res.status(200).json({ success: true, data: report });
});

export const exportReport = asyncHandler(async (req, res) => {
  const format = (req.query.format || 'csv').toLowerCase();
  const report = await generateReport(req.params.type, {
    startDate: req.query.startDate || '',
    endDate: req.query.endDate || '',
  });

  if (format === 'pdf') {
    const settings = await getOrCreateSettings();
    const pdf = await reportToPdfBuffer(report, settings);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}.pdf"`);
    return res.send(pdf);
  }

  const csv = reportToCsv(report);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}.csv"`);
  return res.send(csv);
});
