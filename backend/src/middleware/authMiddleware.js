import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const AUTH_COOKIE_NAME = 'em_token';

export const protect = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];

  if (!token) {
    throw new ApiError(401, 'Authentication required. Please log in.');
  }

  if (!env.jwtSecret) {
    throw new ApiError(500, 'JWT_SECRET is not configured on the server.');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new ApiError(401, 'Session expired or invalid. Please log in again.');
  }

  const user = await User.findById(decoded.sub);
  if (!user || user.role !== 'owner') {
    throw new ApiError(401, 'Unauthorized account.');
  }

  req.user = user;
  next();
});
