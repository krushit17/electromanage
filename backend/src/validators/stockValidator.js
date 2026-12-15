import { z } from 'zod';

export const stockAdjustmentSchema = z.object({
  productId: z.string().trim().min(1, 'Product is required'),
  adjustmentType: z.enum(['ADD', 'REMOVE', 'SET']),
  quantity: z.coerce.number().min(0, 'Quantity cannot be negative'),
  reason: z.string().trim().min(2, 'Please provide a reason').max(300),
});
