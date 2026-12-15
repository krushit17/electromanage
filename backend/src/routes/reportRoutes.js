import { Router } from 'express';
import { getReport, exportReport } from '../controllers/reportController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();
router.use(protect);

router.get('/:type', getReport);
router.get('/:type/export', exportReport);

export default router;
