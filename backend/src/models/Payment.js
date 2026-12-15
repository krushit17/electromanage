import mongoose from 'mongoose';

const paymentAllocationSchema = new mongoose.Schema(
  {
    sale: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      required: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
    },
    allocatedPaise: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    receiptNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    paymentDate: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: [1, 'Payment amount must be greater than zero'],
    },
    paymentMethod: {
      type: String,
      enum: ['CASH', 'UPI', 'MIXED'],
      required: true,
    },
    cashAmountPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    upiAmountPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    referenceNumber: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    allocations: [paymentAllocationSchema],
    openingBalanceAllocatedPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    advanceAddedPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    source: {
      type: String,
      enum: ['CUSTOMER_PAYMENT', 'POS_SALE'],
      default: 'CUSTOMER_PAYMENT',
    },
    linkedSale: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
    },
  },
  { timestamps: true }
);

paymentSchema.index({ customer: 1, paymentDate: -1 });

export const Payment = mongoose.model('Payment', paymentSchema);
