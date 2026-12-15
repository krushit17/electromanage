import { z } from 'zod';

const returnedLineSchema = z.object({
  saleItemId: z.string().trim().min(1),
  quantity: z.coerce.number().positive('Return quantity must be greater than zero'),
});

const exchangeLineSchema = z.object({
  productId: z.string().trim().min(1),
  quantity: z.coerce.number().positive('Exchange quantity must be greater than zero'),
  unitPrice: z.coerce.number().min(0).optional(),
});

export const createReturnSchema = z.object({
  originalSaleId: z.string().trim().min(1, 'Original invoice is required'),
  returnDate: z.string().optional(),
  reason: z.string().trim().min(2, 'Return reason is required').max(300),
  returnedItems: z.array(returnedLineSchema).min(1, 'Select at least one item to return'),
  exchangeItems: z.array(exchangeLineSchema).optional().default([]),
  refundMode: z.enum(['CASH', 'UPI', 'CREDIT_NOTE']).optional().default('CREDIT_NOTE'),
  additionalCashPaid: z.coerce.number().min(0).optional().default(0),
  additionalUpiPaid: z.coerce.number().min(0).optional().default(0),
  notes: z.string().trim().max(500).optional().default(''),
});
