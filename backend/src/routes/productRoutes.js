import { Router } from 'express';
import {
  getProducts,
  getProduct,
  postProduct,
  putProduct,
  deleteProduct,
  uploadProductImage,
} from '../controllers/productController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { uploadImage } from '../middleware/uploadMiddleware.js';
import { createProductSchema, updateProductSchema } from '../validators/productValidator.js';

const router = Router();
router.use(protect);

router.post('/upload-image', uploadImage.single('image'), uploadProductImage);
router.get('/', getProducts);
router.get('/:id', getProduct);
router.post('/', validate(createProductSchema), postProduct);
router.put('/:id', validate(updateProductSchema), putProduct);
router.delete('/:id', deleteProduct);

export default router;
