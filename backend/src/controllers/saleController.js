import { asyncHandler } from '../utils/asyncHandler.js';
import { createSale, listSales, getSaleDetails, cancelSale } from '../services/saleService.js';
import { getOrCreateSettings } from '../utils/sequenceGenerator.js';
import { generateInvoicePdfBuffer } from '../utils/pdfGenerator.js';

export const getSales = asyncHandler(async (req, res) => {
  const data = await listSales({
    search: req.query.search || '',
    paymentStatus: req.query.paymentStatus || '',
    paymentMethod: req.query.paymentMethod || '',
    status: req.query.status || '',
    startDate: req.query.startDate || '',
    endDate: req.query.endDate || '',
    customerId: req.query.customerId || '',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});

export const getSale = asyncHandler(async (req, res) => {
  const data = await getSaleDetails(req.params.id);
  res.status(200).json({ success: true, data });
});

export const postSale = asyncHandler(async (req, res) => {
  const result = await createSale(req.body, req.user._id, req.ip);
  res.status(result.duplicate ? 200 : 201).json({
    success: true,
    message: result.duplicate ? 'Invoice already recorded' : 'Invoice created successfully',
    data: result,
  });
});

export const postCancelSale = asyncHandler(async (req, res) => {
  const sale = await cancelSale(req.params.id, req.body.reason, req.user._id, req.ip);
  res.status(200).json({
    success: true,
    message: 'Invoice cancelled and stock restored',
    data: sale,
  });
});

export const getSalePdf = asyncHandler(async (req, res) => {
  const { sale, items } = await getSaleDetails(req.params.id);
  const settings = await getOrCreateSettings();
  const pdfBuffer = await generateInvoicePdfBuffer({ sale, items, settings });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Invoice-${sale.invoiceNumber}.pdf"`
  );
  res.send(pdfBuffer);
});
