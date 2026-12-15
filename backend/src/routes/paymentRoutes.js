import { Router } from 'express';
import {
  getPayments,
  getPayment,
  postPayment,
  getPaymentPdf,
} from '../controllers/paymentController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { receivePaymentSchema } from '../validators/paymentValidator.js';

const router = Router();
router.use(protect);

router.get('/', getPayments);
router.get('/:id', getPayment);
router.get('/:id/pdf', getPaymentPdf);
router.post('/', validate(receivePaymentSchema), postPayment);

export default router;
