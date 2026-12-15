import { Router } from 'express';
import {
  getSales,
  getSale,
  postSale,
  postCancelSale,
  getSalePdf,
} from '../controllers/saleController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createSaleSchema, cancelSaleSchema } from '../validators/saleValidator.js';

const router = Router();
router.use(protect);

router.get('/', getSales);
router.get('/:id', getSale);
router.get('/:id/pdf', getSalePdf);
router.post('/', validate(createSaleSchema), postSale);
router.post('/:id/cancel', validate(cancelSaleSchema), postCancelSale);

export default router;
