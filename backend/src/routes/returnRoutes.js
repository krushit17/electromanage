import { Router } from 'express';
import { getReturns, postReturn } from '../controllers/returnController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createReturnSchema } from '../validators/returnValidator.js';

const router = Router();
router.use(protect);

router.get('/', getReturns);
router.post('/', validate(createReturnSchema), postReturn);

export default router;
