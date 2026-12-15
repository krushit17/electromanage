import { asyncHandler } from '../utils/asyncHandler.js';
import {
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteOrArchiveProduct,
} from '../services/productService.js';
import { ApiError } from '../utils/ApiError.js';

export const getProducts = asyncHandler(async (req, res) => {
  const data = await listProducts({
    search: req.query.search || '',
    category: req.query.category || '',
    lowStock: req.query.lowStock === 'true',
    outOfStock: req.query.outOfStock === 'true',
    includeArchived: req.query.includeArchived === 'true',
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data });
});

export const getProduct = asyncHandler(async (req, res) => {
  const data = await getProductById(req.params.id);
  res.status(200).json({ success: true, data });
});

export const postProduct = asyncHandler(async (req, res) => {
  const product = await createProduct(req.body, req.user._id, req.ip);
  res.status(201).json({ success: true, message: 'Product created', data: product });
});

export const putProduct = asyncHandler(async (req, res) => {
  const product = await updateProduct(req.params.id, req.body, req.user._id, req.ip);
  res.status(200).json({ success: true, message: 'Product updated', data: product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const result = await deleteOrArchiveProduct(req.params.id, req.user._id, req.ip);
  res.status(200).json({ success: true, ...result });
});

export const uploadProductImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'No image file provided');
  }
  res.status(201).json({
    success: true,
    data: {
      imageUrl: `/uploads/${req.file.filename}`,
    },
  });
});
