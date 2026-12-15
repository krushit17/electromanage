import { asyncHandler } from '../utils/asyncHandler.js';
import { AUTH_COOKIE_NAME } from '../middleware/authMiddleware.js';
import {
  loginOwner,
  changeOwnerPassword,
  getCookieOptions,
} from '../services/authService.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { token, user } = await loginOwner({
    email,
    password,
    ipAddress: req.ip,
  });

  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
  res.status(200).json({
    success: true,
    message: 'Logged in successfully',
    user,
  });
});

export const logout = asyncHandler(async (req, res) => {
  if (req.user) {
    await recordAuditLog({
      actor: req.user._id,
      action: 'AUTH_LOGOUT',
      entityType: 'User',
      entityId: req.user._id,
      summary: `Owner logged out (${req.user.email})`,
      ipAddress: req.ip,
    });
  }

  res.clearCookie(AUTH_COOKIE_NAME, {
    ...getCookieOptions(),
    maxAge: undefined,
  });

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      lastLoginAt: req.user.lastLoginAt,
    },
  });
});

export const updatePassword = asyncHandler(async (req, res) => {
  await changeOwnerPassword({
    userId: req.user._id,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Password updated successfully',
  });
});
