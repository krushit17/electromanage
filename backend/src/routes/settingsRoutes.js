import { Router } from 'express';
import {
  getSettings,
  putSettings,
  uploadShopLogo,
  getAuditLogs,
  downloadBackup,
} from '../controllers/settingsController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { uploadImage } from '../middleware/uploadMiddleware.js';
import { updateSettingsSchema } from '../validators/settingsValidator.js';

const router = Router();
router.use(protect);

router.get('/', getSettings);
router.put('/', validate(updateSettingsSchema), putSettings);
router.post('/upload-logo', uploadImage.single('logo'), uploadShopLogo);
router.get('/audit-logs', getAuditLogs);
router.get('/backup', downloadBackup);

export default router;
