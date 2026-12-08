// 📄 src/lib/models/RentalItem.ts
// Capas sarcófago para alugar. Geridas em /admin/locacao (aba "Capas").
// Ver src/lib/types/rental.ts.
import mongoose, { Schema, Model } from 'mongoose';
import { IRentalItem } from '@/lib/types/rental';

const rentalItemSchema = new Schema<IRentalItem>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, trim: true },
    shortDescription: { type: String, default: '', trim: true, maxlength: 200 },
    description: { type: String, default: '', maxlength: 5000 },
    images: { type: [String], default: [] },
    boardCapacity: { type: Number, default: 1, min: 1, max: 10 },
    maxBoardSize: { type: String, default: '', trim: true, maxlength: 20 },
    hasWheels: { type: Boolean, default: false },
    features: { type: [String], default: [] },
    dailyRate: { type: Number, required: true, min: 0 },
    minDays: { type: Number, default: 10, min: 1 },
    deposit: { type: Number, default: 2500, min: 0 },
    maxInstallments: { type: Number, default: 4, min: 1, max: 12 },
    quantity: { type: Number, default: 1, min: 0 },
    isActive: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

const RentalItem: Model<IRentalItem> =
  mongoose.models.RentalItem ||
  mongoose.model<IRentalItem>('RentalItem', rentalItemSchema);

export default RentalItem;
