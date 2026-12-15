import { Router } from 'express';
import { getExpenses, postExpense, putExpense } from '../controllers/expenseController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createExpenseSchema, updateExpenseSchema } from '../validators/expenseValidator.js';

const router = Router();
router.use(protect);

router.get('/', getExpenses);
router.post('/', validate(createExpenseSchema), postExpense);
router.put('/:id', validate(updateExpenseSchema), putExpense);

export default router;
