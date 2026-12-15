import mongoose from 'mongoose';

const saleItemSchema = new mongoose.Schema(
  {
    sale: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      required: true,
      index: true,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    productSnapshot: {
      name: { type: String, required: true },
      sku: { type: String, required: true },
      hsnCode: { type: String, default: '' },
      unit: { type: String, required: true },
      purchasePricePaise: { type: Number, min: 0, default: 0 },
    },
    quantity: {
      type: Number,
      required: true,
      min: [0.001, 'Quantity must be greater than zero'],
    },
    unitPricePaise: {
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
    gstRate: {
      type: Number,
      required: true,
      min: 0,
    },
    cgstRate: { type: Number, min: 0, default: 0 },
    sgstRate: { type: Number, min: 0, default: 0 },
    igstRate: { type: Number, min: 0, default: 0 },
    cgstPaise: { type: Number, min: 0, default: 0 },
    sgstPaise: { type: Number, min: 0, default: 0 },
    igstPaise: { type: Number, min: 0, default: 0 },
    totalPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    returnedQty: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  { timestamps: true }
);

export const SaleItem = mongoose.model('SaleItem', saleItemSchema);
