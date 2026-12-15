import mongoose from 'mongoose';

const saleSchema = new mongoose.Schema(
  {
    invoiceNumber: {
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
    invoiceDate: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    customerSnapshot: {
      name: { type: String, required: true },
      mobile: { type: String, default: '' },
      address: { type: String, default: '' },
      gstin: { type: String, default: '' },
      stateCode: { type: String, default: '' },
    },
    taxType: {
      type: String,
      enum: ['INTRA_STATE', 'INTER_STATE'],
      default: 'INTRA_STATE',
    },
    gstEnabled: {
      type: Boolean,
      default: true,
    },
    subtotalPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    discountPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    taxableAmountPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    cgstPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    sgstPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    igstPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalTaxPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    roundOffPaise: {
      type: Number,
      default: 0,
    },
    grandTotalPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    cashPaidPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    upiPaidPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    advanceAdjustedPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    paidAmountPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    dueAmountPaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['PAID', 'PARTIAL', 'UNPAID'],
      required: true,
      index: true,
    },
    paymentSummary: {
      type: String,
      enum: ['CASH', 'UPI', 'CREDIT', 'ADVANCE', 'MIXED'],
      required: true,
    },
    status: {
      type: String,
      enum: ['COMPLETED', 'PARTIALLY_RETURNED', 'RETURNED', 'CANCELLED'],
      default: 'COMPLETED',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: '',
    },
    cancelledAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

saleSchema.index({ customer: 1, invoiceDate: -1 });
saleSchema.index({ status: 1, invoiceDate: -1 });

export const Sale = mongoose.model('Sale', saleSchema);
