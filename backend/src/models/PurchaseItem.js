import mongoose from 'mongoose';

const purchaseItemSchema = new mongoose.Schema(
  {
    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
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
    },
    quantity: {
      type: Number,
      required: true,
      min: [0.001, 'Quantity must be greater than zero'],
    },
    purchasePricePaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, min: 0, default: 0 },
    taxableAmountPaise: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true, min: 0 },
    cgstPaise: { type: Number, min: 0, default: 0 },
    sgstPaise: { type: Number, min: 0, default: 0 },
    igstPaise: { type: Number, min: 0, default: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

export const PurchaseItem = mongoose.model('PurchaseItem', purchaseItemSchema);
