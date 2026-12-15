import { z } from 'zod';

const saleLineSchema = z.object({
  productId: z.string().trim().min(1, 'Product is required'),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unitPrice: z.coerce.number().min(0).optional(),
  discount: z.coerce.number().min(0).optional().default(0),
});

export const createSaleSchema = z.object({
  customerId: z.string().trim().min(1, 'Customer is required'),
  invoiceDate: z.string().optional(),
  items: z.array(saleLineSchema).min(1, 'Add at least one product to the bill'),
  extraDiscount: z.coerce.number().min(0).optional().default(0),
  applyRoundOff: z.boolean().optional().default(false),
  taxType: z.enum(['INTRA_STATE', 'INTER_STATE']).optional(),
  cashPaid: z.coerce.number().min(0).optional().default(0),
  upiPaid: z.coerce.number().min(0).optional().default(0),
  advanceAmount: z.coerce.number().min(0).optional().default(0),
  upiReference: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  idempotencyKey: z.string().trim().max(100).optional(),
});

export const cancelSaleSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a cancellation reason').max(300),
});
