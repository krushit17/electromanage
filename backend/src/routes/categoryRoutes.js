import { Router } from 'express';
import { getCategories, postCategory, putCategory } from '../controllers/categoryController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createCategorySchema, updateCategorySchema } from '../validators/categoryValidator.js';

const router = Router();
router.use(protect);

router.get('/', getCategories);
router.post('/', validate(createCategorySchema), postCategory);
router.put('/:id', validate(updateCategorySchema), putCategory);

export default router;
