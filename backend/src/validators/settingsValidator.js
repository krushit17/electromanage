import { z } from 'zod';

export const updateSettingsSchema = z.object({
  shopName: z.string().trim().min(2).max(140).optional(),
  address: z.string().trim().max(400).optional(),
  mobile: z.string().trim().max(20).optional(),
  email: z.string().trim().email().or(z.literal('')).optional(),
  gstin: z.string().trim().max(20).optional(),
  state: z.string().trim().max(60).optional(),
  stateCode: z.string().trim().max(10).optional(),
  logoUrl: z.string().trim().optional(),
  invoicePrefix: z.string().trim().min(1).max(15).optional(),
  nextInvoiceNumber: z.coerce.number().int().min(1).optional(),
  receiptPrefix: z.string().trim().min(1).max(15).optional(),
  nextReceiptNumber: z.coerce.number().int().min(1).optional(),
  purchasePrefix: z.string().trim().min(1).max(15).optional(),
  nextPurchaseNumber: z.coerce.number().int().min(1).optional(),
  returnPrefix: z.string().trim().min(1).max(15).optional(),
  nextReturnNumber: z.coerce.number().int().min(1).optional(),
  defaultPaymentMethod: z.enum(['CASH', 'UPI', 'CREDIT']).optional(),
  defaultInvoiceNotes: z.string().trim().max(500).optional(),
  termsAndConditions: z.string().trim().max(1000).optional(),
  lowStockThreshold: z.coerce.number().min(0).optional(),
  allowNegativeStockOverride: z.boolean().optional(),
  gstConfig: z
    .object({
      enableGst: z.boolean().optional(),
      defaultTaxType: z.enum(['INTRA_STATE', 'INTER_STATE']).optional(),
      priceInclusiveOfGst: z.boolean().optional(),
    })
    .optional(),
});
