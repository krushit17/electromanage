import { asyncHandler } from '../utils/asyncHandler.js';
import {
  receiveCustomerPayment,
  listPayments,
  getPaymentById,
} from '../services/paymentService.js';
import { getOrCreateSettings } from '../utils/sequenceGenerator.js';
import { generatePaymentReceiptPdfBuffer } from '../utils/pdfGenerator.js';

export const getPayments = asyncHandler(async (req, res) => {
  const data = await listPayments({
    customerId: req.query.customerId || '',
    paymentMethod: req.query.paymentMethod || '',
    search: req.query.search || '',
    startDate: req.query.startDate || '',
    endDate: req.query.endDate || '',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});

export const getPayment = asyncHandler(async (req, res) => {
  const payment = await getPaymentById(req.params.id);
  res.status(200).json({ success: true, data: payment });
});

export const postPayment = asyncHandler(async (req, res) => {
  const result = await receiveCustomerPayment(req.body, req.user._id, req.ip);
  res.status(201).json({
    success: true,
    message: `Payment ${result.payment.receiptNumber} recorded`,
    data: result,
  });
});

export const getPaymentPdf = asyncHandler(async (req, res) => {
  const payment = await getPaymentById(req.params.id);
  const settings = await getOrCreateSettings();
  const pdfBuffer = await generatePaymentReceiptPdfBuffer({
    payment,
    customer: payment.customer,
    settings,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Receipt-${payment.receiptNumber}.pdf"`
  );
  res.send(pdfBuffer);
});
