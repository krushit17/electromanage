import { asyncHandler } from '../utils/asyncHandler.js';
import { listCategories, createCategory, updateCategory } from '../services/categoryService.js';

export const getCategories = asyncHandler(async (req, res) => {
  const categories = await listCategories({
    search: req.query.search || '',
    includeInactive: req.query.includeInactive === 'true',
  });
  res.status(200).json({ success: true, data: categories });
});

export const postCategory = asyncHandler(async (req, res) => {
  const category = await createCategory(req.body, req.user._id, req.ip);
  res.status(201).json({ success: true, message: 'Category created', data: category });
});

export const putCategory = asyncHandler(async (req, res) => {
  const category = await updateCategory(req.params.id, req.body, req.user._id, req.ip);
  res.status(200).json({ success: true, message: 'Category updated', data: category });
});
