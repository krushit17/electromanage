import { Router } from 'express';
import {
  getSuppliers,
  getSupplier,
  postSupplier,
  putSupplier,
  postSupplierPayment,
} from '../controllers/supplierController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createSupplierSchema,
  updateSupplierSchema,
  supplierPaymentSchema,
} from '../validators/supplierValidator.js';

const router = Router();
router.use(protect);

router.get('/', getSuppliers);
router.get('/:id', getSupplier);
router.post('/', validate(createSupplierSchema), postSupplier);
router.put('/:id', validate(updateSupplierSchema), putSupplier);
router.post('/:id/payments', validate(supplierPaymentSchema), postSupplierPayment);

export default router;
