import mongoose from 'mongoose';

const purchaseSchema = new mongoose.Schema(
  {
    purchaseNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    supplierInvoiceNumber: {
      type: String,
      required: true,
      trim: true,
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
      index: true,
    },
    purchaseDate: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    taxType: {
      type: String,
      enum: ['INTRA_STATE', 'INTER_STATE'],
      default: 'INTRA_STATE',
    },
    subtotalPaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, min: 0, default: 0 },
    taxableAmountPaise: { type: Number, required: true, min: 0 },
    cgstPaise: { type: Number, min: 0, default: 0 },
    sgstPaise: { type: Number, min: 0, default: 0 },
    igstPaise: { type: Number, min: 0, default: 0 },
    totalTaxPaise: { type: Number, min: 0, default: 0 },
    grandTotalPaise: { type: Number, required: true, min: 0 },
    paidAmountPaise: { type: Number, min: 0, default: 0 },
    dueAmountPaise: { type: Number, min: 0, default: 0 },
    paymentStatus: {
      type: String,
      enum: ['PAID', 'PARTIAL', 'UNPAID'],
      required: true,
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ['CASH', 'UPI', 'BANK_TRANSFER', 'CREDIT'],
      default: 'CREDIT',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

purchaseSchema.index({ supplier: 1, purchaseDate: -1 });

export const Purchase = mongoose.model('Purchase', purchaseSchema);
