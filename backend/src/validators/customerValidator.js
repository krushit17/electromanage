import { z } from 'zod';

export const createCustomerSchema = z.object({
  name: z.string().trim().min(2, 'Customer name is required').max(120),
  mobile: z
    .string()
    .trim()
    .min(10, 'Enter a valid mobile number (min 10 digits)')
    .max(20),
  address: z.string().trim().max(300).optional().default(''),
  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .or(z.literal(''))
    .optional()
    .default(''),
  gstin: z.string().trim().max(20).optional().default(''),
  state: z.string().trim().max(60).optional().default(''),
  stateCode: z.string().trim().max(10).optional().default(''),
  // Positive = customer owes shop (opening udhaar); Negative = customer has opening advance
  openingBalance: z.coerce.number().optional().default(0),
  notes: z.string().trim().max(500).optional().default(''),
});

export const updateCustomerSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    mobile: z.string().trim().min(10).max(20).optional(),
    address: z.string().trim().max(300).optional(),
    email: z.string().trim().email().or(z.literal('')).optional(),
    gstin: z.string().trim().max(20).optional(),
    state: z.string().trim().max(60).optional(),
    stateCode: z.string().trim().max(10).optional(),
    notes: z.string().trim().max(500).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, 'At least one field must be provided');
