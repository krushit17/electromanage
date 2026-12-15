import mongoose from 'mongoose';

export const PRODUCT_UNITS = ['Piece', 'Box', 'Meter', 'Roll', 'Packet', 'Kg'];

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      maxlength: 160,
    },
    sku: {
      type: String,
      required: [true, 'SKU / Product code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 60,
    },
    hsnCode: {
      type: String,
      trim: true,
      maxlength: 20,
      default: '',
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required'],
      index: true,
    },
    brand: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    purchasePricePaise: {
      type: Number,
      required: true,
      min: [0, 'Purchase price cannot be negative'],
    },
    sellingPricePaise: {
      type: Number,
      required: true,
      min: [0, 'Selling price cannot be negative'],
    },
    gstRate: {
      type: Number,
      required: true,
      min: [0, 'GST rate cannot be negative'],
      max: [100, 'GST rate cannot exceed 100%'],
      default: 18,
    },
    unit: {
      type: String,
      enum: PRODUCT_UNITS,
      required: true,
      default: 'Piece',
    },
    stockQty: {
      type: Number,
      default: 0,
    },
    minStockLevel: {
      type: Number,
      min: [0, 'Minimum stock level cannot be negative'],
      default: 5,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', sku: 'text', brand: 'text' });
productSchema.index({ category: 1, isArchived: 1 });

export const Product = mongoose.model('Product', productSchema);
