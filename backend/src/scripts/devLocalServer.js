import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

// Ensure safe local-dev defaults before importing app/env
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'local_dev_electromanage_jwt_secret_replace_in_prod_32chars';
}

const { createApp } = await import('../app.js');
const { connectDB, disconnectDB } = await import('../config/db.js');
const { env } = await import('../config/env.js');
const { User } = await import('../models/User.js');
const { ShopSettings } = await import('../models/ShopSettings.js');
const { Category } = await import('../models/Category.js');
const { Customer } = await import('../models/Customer.js');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const localDbPath = path.resolve(__dirname, '../../.local-mongo');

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

async function bootstrapDefaults() {
  const email = (process.env.OWNER_EMAIL || 'owner@electromanage.local').toLowerCase().trim();
  const password = process.env.OWNER_PASSWORD || 'Owner@12345';
  const name = process.env.OWNER_NAME || 'Shop Owner';

  const existingOwner = await User.findOne({ role: 'owner' });
  if (!existingOwner) {
    const passwordHash = await bcrypt.hash(password, 12);
    await User.create({ name, email, passwordHash, role: 'owner' });
    console.log(`Seeded local owner account: ${email}`);
  } else {
    console.log(`Owner account ready: ${existingOwner.email}`);
  }

  const settings = await ShopSettings.findOne({ key: 'DEFAULT' });
  if (!settings) {
    await ShopSettings.create({ key: 'DEFAULT' });
  }

  if ((await Category.countDocuments()) === 0) {
    for (const cat of DEFAULT_CATEGORIES) {
      await Category.create(cat);
    }
    console.log(`Seeded ${DEFAULT_CATEGORIES.length} electrical categories.`);
  }

  if (!(await Customer.findOne({ mobile: '0000000000' }))) {
    await Customer.create({
      name: 'Walk-in Cash Customer',
      mobile: '0000000000',
      address: 'Counter Sale',
      notes: 'Default counter customer for quick cash/UPI bills',
    });
  }
}

async function startLocal() {
  let replSet = null;

  if (env.mongodbUri) {
    await connectDB(env.mongodbUri);
  } else {
    if (!fs.existsSync(localDbPath)) {
      fs.mkdirSync(localDbPath, { recursive: true });
    }
    console.log('MONGODB_URI not set. Starting local persistent MongoDB Replica Set...');
    const lockFile = path.join(localDbPath, 'mongod.lock');
    if (fs.existsSync(lockFile)) {
      fs.unlinkSync(lockFile);
    }
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger', name: 'emrs' },
      instanceOpts: [{ dbPath: localDbPath, port: 27019 }],
    });
    await connectDB(replSet.getUri('electromanage'));
  }

  await bootstrapDefaults();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`ElectroManage API ready at http://localhost:${env.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received. Shutting down cleanly...`);
    server.close(async () => {
      await disconnectDB();
      if (replSet) await replSet.stop();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startLocal().catch((err) => {
  console.error('Failed to start local server:', err);
  process.exit(1);
});
