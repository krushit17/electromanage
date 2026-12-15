import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import productRoutes from './routes/productRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import saleRoutes from './routes/saleRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import supplierRoutes from './routes/supplierRoutes.js';
import purchaseRoutes from './routes/purchaseRoutes.js';
import stockRoutes from './routes/stockRoutes.js';
import returnRoutes from './routes/returnRoutes.js';
import expenseRoutes from './routes/expenseRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import { notFoundHandler, errorHandler } from './middleware/errorMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:', 'http:'],
          connectSrc: ["'self'", 'https:', 'http:'],
        },
      },
    })
  );

  const allowedOrigins = env.clientUrl.split(',').map((origin) => origin.trim());
  if (process.env.RENDER_EXTERNAL_URL) {
    allowedOrigins.push(process.env.RENDER_EXTERNAL_URL.trim());
  }
  const localLanRegex =
    /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

  app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');
      const host = req.get('host');
      const selfOrigin = host ? `${req.protocol}://${host}` : '';

      const isAllowed =
        !origin ||
        origin === selfOrigin ||
        allowedOrigins.includes(origin) ||
        (env.nodeEnv !== 'production' && localLanRegex.test(origin));

      if (isAllowed) {
        return callback(null, { origin: true, credentials: true });
      }
      return callback(new Error(`CORS blocked origin: ${origin}`));
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());

  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));
  }

  // Serve uploaded product images and shop logo
  app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

  // Public health & auth routes
  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);

  // Protected business API routes
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/sales', saleRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/suppliers', supplierRoutes);
  app.use('/api/purchases', purchaseRoutes);
  app.use('/api/stock', stockRoutes);
  app.use('/api/returns', returnRoutes);
  app.use('/api/expenses', expenseRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/settings', settingsRoutes);

  // Serve built React frontend in single-service production deployments (e.g. Render)
  const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');
  if (
    (env.nodeEnv === 'production' || process.env.SERVE_FRONTEND === 'true') &&
    fs.existsSync(frontendDistPath)
  ) {
    app.use(express.static(frontendDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
        return next();
      }
      return res.sendFile(path.join(frontendDistPath, 'index.html'));
    });
  }

  // Centralized 404 & error handlers
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
