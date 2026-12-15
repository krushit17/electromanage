import mongoose from 'mongoose';

export const EXPENSE_CATEGORIES = [
  'Electricity Bill',
  'Shop Rent',
  'Transportation',
  'Maintenance',
  'Packaging & Supplies',
  'Telephone & Internet',
  'Other Expenses',
];

const expenseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
      maxlength: 140,
    },
    category: {
      type: String,
      required: [true, 'Expense category is required'],
      trim: true,
      index: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: [1, 'Expense amount must be greater than zero'],
    },
    paymentMethod: {
      type: String,
      enum: ['CASH', 'UPI', 'BANK_TRANSFER'],
      required: true,
      default: 'CASH',
    },
    expenseDate: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    referenceNumber: {
      type: String,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  { timestamps: true }
);

export const Expense = mongoose.model('Expense', expenseSchema);
