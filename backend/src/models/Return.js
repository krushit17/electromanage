import mongoose from 'mongoose';

const returnedItemSchema = new mongoose.Schema(
  {
    saleItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SaleItem',
      required: true,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    productName: { type: String, required: true },
    sku: { type: String, required: true },
    unit: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0.001 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true, min: 0 },
    refundAmountPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const exchangeItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    productName: { type: String, required: true },
    sku: { type: String, required: true },
    unit: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0.001 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true, min: 0 },
    cgstPaise: { type: Number, min: 0, default: 0 },
    sgstPaise: { type: Number, min: 0, default: 0 },
    igstPaise: { type: Number, min: 0, default: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const returnSchema = new mongoose.Schema(
  {
    returnNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    originalSale: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      required: true,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    returnDate: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    returnedItems: {
      type: [returnedItemSchema],
      validate: [(v) => v.length > 0, 'At least one returned item is required'],
    },
    exchangeItems: {
      type: [exchangeItemSchema],
      default: [],
    },
    totalReturnValuePaise: { type: Number, required: true, min: 0 },
    totalExchangeValuePaise: { type: Number, min: 0, default: 0 },
    // Positive = net credit/refund owed to customer; Negative = customer owes difference
    netSettlementPaise: { type: Number, required: true },
    settlementType: {
      type: String,
      enum: ['CASH_REFUND', 'UPI_REFUND', 'CREDIT_NOTE', 'EXCHANGE_EVEN', 'ADDITIONAL_PAYMENT'],
      required: true,
    },
    cashRefundedPaise: { type: Number, min: 0, default: 0 },
    upiRefundedPaise: { type: Number, min: 0, default: 0 },
    creditAdjustedPaise: { type: Number, min: 0, default: 0 },
    additionalCashPaidPaise: { type: Number, min: 0, default: 0 },
    additionalUpiPaidPaise: { type: Number, min: 0, default: 0 },
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

export const Return = mongoose.model('Return', returnSchema);
