import { z } from 'zod';

export const createExpenseSchema = z.object({
  title: z.string().trim().min(2, 'Expense title is required').max(140),
  category: z.string().trim().min(2, 'Category is required').max(80),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  paymentMethod: z.enum(['CASH', 'UPI', 'BANK_TRANSFER']).default('CASH'),
  expenseDate: z.string().optional(),
  referenceNumber: z.string().trim().max(100).optional().default(''),
  description: z.string().trim().max(500).optional().default(''),
});

export const updateExpenseSchema = createExpenseSchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'At least one field must be provided');
