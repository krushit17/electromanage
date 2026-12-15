import mongoose from 'mongoose';

const shopSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'DEFAULT',
      unique: true,
      immutable: true,
    },
    shopName: {
      type: String,
      required: true,
      trim: true,
      default: 'ElectroManage Electricals',
    },
    address: {
      type: String,
      trim: true,
      default: 'Main Market Road, Electrical Hub',
    },
    mobile: {
      type: String,
      trim: true,
      default: '9876543210',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    state: {
      type: String,
      trim: true,
      default: 'Gujarat',
    },
    stateCode: {
      type: String,
      trim: true,
      default: '24',
    },
    logoUrl: {
      type: String,
      trim: true,
      default: '',
    },
    invoicePrefix: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'EM-',
    },
    nextInvoiceNumber: {
      type: Number,
      min: 1,
      default: 1,
    },
    receiptPrefix: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'RCP-',
    },
    nextReceiptNumber: {
      type: Number,
      min: 1,
      default: 1,
    },
    purchasePrefix: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'PUR-',
    },
    nextPurchaseNumber: {
      type: Number,
      min: 1,
      default: 1,
    },
    returnPrefix: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'RET-',
    },
    nextReturnNumber: {
      type: Number,
      min: 1,
      default: 1,
    },
    defaultPaymentMethod: {
      type: String,
      enum: ['CASH', 'UPI', 'CREDIT'],
      default: 'CASH',
    },
    defaultInvoiceNotes: {
      type: String,
      trim: true,
      default: 'Thank you for your business!',
    },
    termsAndConditions: {
      type: String,
      trim: true,
      default:
        '1. Goods once sold will be exchanged only within 7 days with original bill.\n2. Warranty as per manufacturer terms.',
    },
    lowStockThreshold: {
      type: Number,
      min: 0,
      default: 5,
    },
    allowNegativeStockOverride: {
      type: Boolean,
      default: false,
    },
    gstConfig: {
      enableGst: { type: Boolean, default: true },
      defaultTaxType: {
        type: String,
        enum: ['INTRA_STATE', 'INTER_STATE'],
        default: 'INTRA_STATE',
      },
      priceInclusiveOfGst: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

export const ShopSettings = mongoose.model('ShopSettings', shopSettingsSchema);
