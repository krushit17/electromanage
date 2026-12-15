import { Router } from 'express';
import { login, logout, getMe, updatePassword } from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { authRateLimiter } from '../middleware/rateLimitMiddleware.js';
import { loginSchema, changePasswordSchema } from '../validators/authValidator.js';

const router = Router();

router.post('/login', authRateLimiter, validate(loginSchema), login);
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);
router.patch('/password', protect, validate(changePasswordSchema), updatePassword);

export default router;
