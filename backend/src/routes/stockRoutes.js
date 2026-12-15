import { Router } from 'express';
import { getStock, postStockAdjust, getStockMovements } from '../controllers/stockController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { stockAdjustmentSchema } from '../validators/stockValidator.js';

const router = Router();
router.use(protect);

router.get('/', getStock);
router.get('/movements', getStockMovements);
router.post('/adjust', validate(stockAdjustmentSchema), postStockAdjust);

export default router;
