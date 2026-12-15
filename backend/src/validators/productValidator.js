import { z } from 'zod';
import { PRODUCT_UNITS } from '../models/Product.js';

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(160),
  sku: z.string().trim().min(1, 'SKU is required').max(60),
  hsnCode: z.string().trim().max(20).optional().default(''),
  category: z.string().trim().min(1, 'Category is required'),
  brand: z.string().trim().max(80).optional().default(''),
  description: z.string().trim().max(1000).optional().default(''),
  imageUrl: z.string().trim().optional().default(''),
  purchasePrice: z.coerce.number().min(0, 'Purchase price cannot be negative'),
  sellingPrice: z.coerce.number().min(0, 'Selling price cannot be negative'),
  gstRate: z.coerce.number().min(0).max(100).default(18),
  unit: z.enum(PRODUCT_UNITS).default('Piece'),
  stockQty: z.coerce.number().min(0, 'Initial stock cannot be negative').optional().default(0),
  minStockLevel: z.coerce.number().min(0).optional().default(5),
});

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    sku: z.string().trim().min(1).max(60).optional(),
    hsnCode: z.string().trim().max(20).optional(),
    category: z.string().trim().min(1).optional(),
    brand: z.string().trim().max(80).optional(),
    description: z.string().trim().max(1000).optional(),
    imageUrl: z.string().trim().optional(),
    purchasePrice: z.coerce.number().min(0).optional(),
    sellingPrice: z.coerce.number().min(0).optional(),
    gstRate: z.coerce.number().min(0).max(100).optional(),
    unit: z.enum(PRODUCT_UNITS).optional(),
    minStockLevel: z.coerce.number().min(0).optional(),
    isArchived: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, 'At least one field must be provided');
