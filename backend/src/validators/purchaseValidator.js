import { z } from 'zod';

const purchaseLineSchema = z.object({
  productId: z.string().trim().min(1, 'Product is required'),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  purchasePrice: z.coerce.number().min(0, 'Purchase price cannot be negative'),
  gstRate: z.coerce.number().min(0).max(100).optional(),
  discount: z.coerce.number().min(0).optional().default(0),
});

export const createPurchaseSchema = z.object({
  supplierId: z.string().trim().min(1, 'Supplier is required'),
  supplierInvoiceNumber: z.string().trim().min(1, 'Supplier invoice number is required').max(60),
  purchaseDate: z.string().optional(),
  taxType: z.enum(['INTRA_STATE', 'INTER_STATE']).optional(),
  items: z.array(purchaseLineSchema).min(1, 'Add at least one product'),
  extraDiscount: z.coerce.number().min(0).optional().default(0),
  paidAmount: z.coerce.number().min(0).optional().default(0),
  paymentMethod: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CREDIT']).default('CREDIT'),
  referenceNumber: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  updateProductCostPrice: z.boolean().optional().default(true),
});
