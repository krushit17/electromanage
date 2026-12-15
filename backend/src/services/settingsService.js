import { getOrCreateSettings } from '../utils/sequenceGenerator.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { AuditLog } from '../models/AuditLog.js';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { Customer } from '../models/Customer.js';
import { Supplier } from '../models/Supplier.js';
import { Sale } from '../models/Sale.js';
import { SaleItem } from '../models/SaleItem.js';
import { Payment } from '../models/Payment.js';
import { Purchase } from '../models/Purchase.js';
import { PurchaseItem } from '../models/PurchaseItem.js';
import { SupplierPayment } from '../models/SupplierPayment.js';
import { StockMovement } from '../models/StockMovement.js';
import { Return } from '../models/Return.js';
import { Expense } from '../models/Expense.js';

export async function getShopSettings() {
  const settings = await getOrCreateSettings();
  return settings.toObject();
}

export async function updateShopSettings(payload, userId, ipAddress) {
  const settings = await getOrCreateSettings();

  const scalarFields = [
    'shopName',
    'address',
    'mobile',
    'email',
    'gstin',
    'state',
    'stateCode',
    'logoUrl',
    'invoicePrefix',
    'nextInvoiceNumber',
    'receiptPrefix',
    'nextReceiptNumber',
    'purchasePrefix',
    'nextPurchaseNumber',
    'returnPrefix',
    'nextReturnNumber',
    'defaultPaymentMethod',
    'defaultInvoiceNotes',
    'termsAndConditions',
    'lowStockThreshold',
    'allowNegativeStockOverride',
  ];

  for (const field of scalarFields) {
    if (payload[field] !== undefined) {
      settings[field] = payload[field];
    }
  }

  if (payload.gstConfig) {
    if (payload.gstConfig.enableGst !== undefined) {
      settings.gstConfig.enableGst = payload.gstConfig.enableGst;
    }
    if (payload.gstConfig.defaultTaxType !== undefined) {
      settings.gstConfig.defaultTaxType = payload.gstConfig.defaultTaxType;
    }
    if (payload.gstConfig.priceInclusiveOfGst !== undefined) {
      settings.gstConfig.priceInclusiveOfGst = payload.gstConfig.priceInclusiveOfGst;
    }
  }

  await settings.save();

  await recordAuditLog({
    actor: userId,
    action: 'SETTINGS_UPDATED',
    entityType: 'ShopSettings',
    entityId: settings._id,
    summary: `Updated shop settings for "${settings.shopName}"`,
    ipAddress,
  });

  return settings.toObject();
}

export async function listAuditLogs({ action = '', entityType = '', page = 1, limit = 30 } = {}) {
  const filter = {};
  if (action) filter.action = action;
  if (entityType) filter.entityType = entityType;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 30));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actor', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum) || 1,
    },
  };
}

export async function exportShopBackup(userId, ipAddress) {
  const [
    shopSettings,
    categories,
    products,
    customers,
    suppliers,
    sales,
    saleItems,
    payments,
    purchases,
    purchaseItems,
    supplierPayments,
    stockMovements,
    returns,
    expenses,
  ] = await Promise.all([
    getOrCreateSettings(),
    Category.find().lean(),
    Product.find().lean(),
    Customer.find().lean(),
    Supplier.find().lean(),
    Sale.find().lean(),
    SaleItem.find().lean(),
    Payment.find().lean(),
    Purchase.find().lean(),
    PurchaseItem.find().lean(),
    SupplierPayment.find().lean(),
    StockMovement.find().lean(),
    Return.find().lean(),
    Expense.find().lean(),
  ]);

  await recordAuditLog({
    actor: userId,
    action: 'BACKUP_EXPORTED',
    entityType: 'ShopSettings',
    entityId: shopSettings._id,
    summary: 'Exported full shop JSON backup',
    ipAddress,
  });

  return {
    exportedAt: new Date().toISOString(),
    app: 'ElectroManage',
    version: '1.0.0',
    collections: {
      shopSettings,
      categories,
      products,
      customers,
      suppliers,
      sales,
      saleItems,
      payments,
      purchases,
      purchaseItems,
      supplierPayments,
      stockMovements,
      returns,
      expenses,
    },
  };
}
