import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';

async function startServer() {
  try {
    if (env.mongodbUri) {
      await connectDB();
    } else {
      console.warn(
        'Warning: MONGODB_URI is not set. Starting server without database connection (configure backend/.env for DB access).'
      );
    }

    const app = createApp();
    const server = app.listen(env.port, () => {
      console.log(`ElectroManage API running on http://localhost:${env.port} (${env.nodeEnv})`);
    });

    const shutdown = async (signal) => {
      console.log(`${signal} received. Closing server...`);
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();
