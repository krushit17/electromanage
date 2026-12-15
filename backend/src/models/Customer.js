import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      maxlength: 120,
    },
    mobile: {
      type: String,
      required: [true, 'Mobile number is required'],
      unique: true,
      trim: true,
      maxlength: 20,
    },
    address: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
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
      maxlength: 20,
      default: '',
    },
    state: {
      type: String,
      trim: true,
      default: '',
    },
    stateCode: {
      type: String,
      trim: true,
      default: '',
    },
    // Signed opening balance: > 0 means opening receivable (udhaar), < 0 means opening advance
    openingBalancePaise: {
      type: Number,
      default: 0,
    },
    // Unpaid portion of positive opening balance
    openingBalanceDuePaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    // Total receivable due (openingBalanceDuePaise + sum of unpaid sales dueAmountPaise)
    outstandingBalancePaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    // Available unallocated advance credit
    advanceBalancePaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

customerSchema.index({ name: 'text', mobile: 'text' });

export const Customer = mongoose.model('Customer', customerSchema);
