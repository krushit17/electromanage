import bcrypt from 'bcryptjs';
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { User } from './models/User.js';
import { ShopSettings } from './models/ShopSettings.js';
import { Category } from './models/Category.js';
import { Customer } from './models/Customer.js';

const DEFAULT_CATEGORIES = [
  { name: 'Wires and Cables', description: 'House wiring, armored cables, flexible cords' },
  { name: 'Switches', description: 'Modular switches, sockets, regulators, bell pushes' },
  { name: 'Lights', description: 'LED bulbs, tube lights, panel lights, floodlights' },
  { name: 'Fans', description: 'Ceiling fans, exhaust fans, pedestal & wall fans' },
  { name: 'Electrical Accessories', description: 'Holders, plugs, extension boards, tapes, testers' },
  { name: 'MCB and Distribution Boards', description: 'MCBs, RCCBs, isolators, DB boxes' },
  { name: 'Pipes and Conduits', description: 'PVC conduits, bends, junction boxes, casing' },
  { name: 'Other Electrical Items', description: 'Miscellaneous electrical hardware and tools' },
];

async function ensureInitialBootstrap() {
  const existingOwner = await User.exists({ role: 'owner' });
  if (!existingOwner && process.env.OWNER_EMAIL && process.env.OWNER_PASSWORD) {
    const email = process.env.OWNER_EMAIL.trim().toLowerCase();
    const password = process.env.OWNER_PASSWORD;
    if (password.length >= 8) {
      const passwordHash = await bcrypt.hash(password, 12);
      await User.create({
        name: (process.env.OWNER_NAME || 'Shop Owner').trim(),
        email,
        passwordHash,
        role: 'owner',
      });
      console.log(`Initial owner account created: ${email}`);
    }
  }

  if (!(await ShopSettings.exists({ key: 'DEFAULT' }))) {
    await ShopSettings.create({ key: 'DEFAULT' });
  }

  if ((await Category.countDocuments()) === 0) {
    for (const cat of DEFAULT_CATEGORIES) {
      await Category.create(cat);
    }
  }

  if (!(await Customer.exists({ mobile: '0000000000' }))) {
    await Customer.create({
      name: 'Walk-in Cash Customer',
      mobile: '0000000000',
      address: 'Counter Sale',
      notes: 'Default counter customer for quick cash/UPI bills',
    });
  }
}

async function startServer() {
  try {
    if (env.mongodbUri) {
      await connectDB();
      await ensureInitialBootstrap();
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
