import { ShopSettings } from '../models/ShopSettings.js';

const SEQUENCE_CONFIG = {
  invoice: { prefixField: 'invoicePrefix', counterField: 'nextInvoiceNumber', defaultPrefix: 'EM-' },
  receipt: { prefixField: 'receiptPrefix', counterField: 'nextReceiptNumber', defaultPrefix: 'RCP-' },
  purchase: {
    prefixField: 'purchasePrefix',
    counterField: 'nextPurchaseNumber',
    defaultPrefix: 'PUR-',
  },
  return: { prefixField: 'returnPrefix', counterField: 'nextReturnNumber', defaultPrefix: 'RET-' },
};

/**
 * Ensures singleton ShopSettings exists and atomically allocates the next formatted sequence number.
 */
export async function getOrCreateSettings(session = null) {
  let settings = await ShopSettings.findOne({ key: 'DEFAULT' }).session(session);
  if (!settings) {
    const created = await ShopSettings.create([{ key: 'DEFAULT' }], { session });
    settings = created[0];
  }
  return settings;
}

export async function generateNextNumber(type, session = null) {
  const config = SEQUENCE_CONFIG[type];
  if (!config) {
    throw new Error(`Unsupported sequence type: ${type}`);
  }

  // Ensure settings doc exists before atomic increment
  await getOrCreateSettings(session);

  const before = await ShopSettings.findOneAndUpdate(
    { key: 'DEFAULT' },
    { $inc: { [config.counterField]: 1 } },
    { new: false, session }
  );

  const seqNum = before?.[config.counterField] ?? 1;
  const prefix = before?.[config.prefixField] || config.defaultPrefix;
  return `${prefix}${String(seqNum).padStart(5, '0')}`;
}
