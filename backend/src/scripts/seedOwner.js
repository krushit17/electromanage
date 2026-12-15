import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { ShopSettings } from '../models/ShopSettings.js';
import { Category } from '../models/Category.js';
import { Customer } from '../models/Customer.js';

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

async function seedOwner() {
  const name = (process.env.OWNER_NAME || 'Shop Owner').trim();
  const email = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD || '';

  if (!email || !password || password.length < 8) {
    console.error(
      'Please set OWNER_EMAIL and OWNER_PASSWORD (min 8 chars) in backend/.env before running seed:owner.'
    );
    process.exit(1);
  }

  await connectDB();

  try {
    const existingOwner = await User.findOne({ role: 'owner' });
    if (existingOwner) {
      console.log(`Owner account already exists (${existingOwner.email}). No changes made to User.`);
    } else {
      const passwordHash = await bcrypt.hash(password, 12);
      const owner = await User.create({
        name,
        email,
        passwordHash,
        role: 'owner',
      });
      console.log(`Owner account created: ${owner.email}`);
    }

    const existingSettings = await ShopSettings.findOne({ key: 'DEFAULT' });
    if (!existingSettings) {
      await ShopSettings.create({ key: 'DEFAULT' });
      console.log('Default ShopSettings created.');
    }

    const categoryCount = await Category.countDocuments();
    if (categoryCount === 0) {
      for (const cat of DEFAULT_CATEGORIES) {
        await Category.create(cat);
      }
      console.log(`Seeded ${DEFAULT_CATEGORIES.length} standard electrical categories.`);
    }

    const walkInExists = await Customer.findOne({ mobile: '0000000000' });
    if (!walkInExists) {
      await Customer.create({
        name: 'Walk-in Cash Customer',
        mobile: '0000000000',
        address: 'Counter Sale',
        notes: 'Default counter customer for quick cash/UPI bills',
      });
      console.log('Default Walk-in Cash Customer created.');
    }
  } finally {
    await disconnectDB();
  }
}

seedOwner().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
