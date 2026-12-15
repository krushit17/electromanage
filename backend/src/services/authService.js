import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export function signOwnerToken(user) {
  if (!env.jwtSecret) {
    throw new ApiError(500, 'JWT_SECRET is not configured on the server.');
  }
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

export function getCookieOptions() {
  const isProd = env.nodeEnv === 'production';
  const sameOriginProd = process.env.SERVE_FRONTEND === 'true';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd && !sameOriginProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/',
  };
}

export async function loginOwner({ email, password, ipAddress }) {
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password');
  }

  user.lastLoginAt = new Date();
  await user.save();

  await recordAuditLog({
    actor: user._id,
    action: 'AUTH_LOGIN',
    entityType: 'User',
    entityId: user._id,
    summary: `Owner logged in (${user.email})`,
    ipAddress,
  });

  const token = signOwnerToken(user);

  return {
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      lastLoginAt: user.lastLoginAt,
    },
  };
}

export async function changeOwnerPassword({ userId, currentPassword, newPassword, ipAddress }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new ApiError(404, 'Owner account not found');
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ApiError(400, 'Current password is incorrect');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();

  await recordAuditLog({
    actor: user._id,
    action: 'AUTH_PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user._id,
    summary: 'Owner password updated',
    ipAddress,
  });
}
