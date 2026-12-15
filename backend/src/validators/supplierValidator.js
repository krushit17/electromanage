import { z } from 'zod';

export const createSupplierSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required').max(140),
  mobile: z.string().trim().min(10, 'Enter a valid mobile number').max(20),
  address: z.string().trim().max(300).optional().default(''),
  email: z.string().trim().email().or(z.literal('')).optional().default(''),
  gstin: z.string().trim().max(20).optional().default(''),
  state: z.string().trim().max(60).optional().default(''),
  stateCode: z.string().trim().max(10).optional().default(''),
  openingBalance: z.coerce.number().min(0).optional().default(0),
  notes: z.string().trim().max(500).optional().default(''),
});

export const updateSupplierSchema = createSupplierSchema
  .omit({ openingBalance: true })
  .partial()
  .extend({ isActive: z.boolean().optional() })
  .refine((d) => Object.keys(d).length > 0, 'At least one field must be provided');

export const supplierPaymentSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  paymentMethod: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE']),
  paymentDate: z.string().optional(),
  referenceNumber: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  purchaseId: z.string().trim().optional(),
  idempotencyKey: z.string().trim().max(120).optional(),
});
