import { Router } from 'express';
import { getPurchases, getPurchase, postPurchase } from '../controllers/purchaseController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createPurchaseSchema } from '../validators/purchaseValidator.js';

const router = Router();
router.use(protect);

router.get('/', getPurchases);
router.get('/:id', getPurchase);
router.post('/', validate(createPurchaseSchema), postPurchase);

export default router;
