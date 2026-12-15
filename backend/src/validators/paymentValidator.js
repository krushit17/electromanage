import { z } from 'zod';

const allocationItemSchema = z.object({
  saleId: z.string().trim().min(1),
  amount: z.coerce.number().positive('Allocation amount must be positive'),
});

export const receivePaymentSchema = z.object({
  customerId: z.string().trim().min(1, 'Customer is required'),
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  paymentMethod: z.enum(['CASH', 'UPI']),
  paymentDate: z.string().optional(),
  referenceNumber: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  allocations: z.array(allocationItemSchema).optional().default([]),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});
