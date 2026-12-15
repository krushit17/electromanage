import mongoose from 'mongoose';
import { env } from './env.js';

/**
 * Connect to MongoDB Atlas using Mongoose.
 * Enforces strictQuery and logs connection state cleanly without exposing credentials.
 */
export async function connectDB(uriOverride) {
  const uri = uriOverride || env.mongodbUri;

  if (!uri) {
    throw new Error('MONGODB_URI is not configured in environment variables.');
  }

  mongoose.set('strictQuery', true);

  const conn = await mongoose.connect(uri, {
    autoIndex: env.nodeEnv !== 'production',
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
