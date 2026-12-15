import { Router } from 'express';
import {
  getCustomers,
  getCustomer,
  getLedger,
  postCustomer,
  putCustomer,
} from '../controllers/customerController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createCustomerSchema, updateCustomerSchema } from '../validators/customerValidator.js';

const router = Router();
router.use(protect);

router.get('/', getCustomers);
router.get('/:id', getCustomer);
router.get('/:id/ledger', getLedger);
router.post('/', validate(createCustomerSchema), postCustomer);
router.put('/:id', validate(updateCustomerSchema), putCustomer);

export default router;
