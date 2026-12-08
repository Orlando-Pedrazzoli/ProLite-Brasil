// 📄 src/lib/models/RentalRequest.ts
// Pedidos de reserva de capa sarcófago (formulário /locacao).
// Fluxo: pending → confirmed → picked_up → returned (ou cancelled).
// Só confirmed/picked_up ocupam unidades nas datas (ver
// src/lib/rental/availability.ts).
import mongoose, { Schema, Model } from 'mongoose';
import { IRentalRequest } from '@/lib/types/rental';

const STATUSES = ['pending', 'confirmed', 'picked_up', 'returned', 'cancelled'];

const rentalRequestSchema = new Schema<IRentalRequest>(
  {
    code: { type: String, required: true, unique: true },
    item: {
      type: Schema.Types.ObjectId,
      ref: 'RentalItem',
      required: true,
      index: true,
    },
    itemSnapshot: {
      name: { type: String, required: true },
      image: { type: String, default: '' },
      dailyRate: { type: Number, required: true },
      deposit: { type: Number, default: 0 },
    },
    days: { type: Number, required: true, min: 1 },
    pickupDate: { type: Date, required: true },
    returnDate: { type: Date, required: true },
    total: { type: Number, required: true },

    customer: {
      name: { type: String, required: true, trim: true, maxlength: 120 },
      email: { type: String, required: true, lowercase: true, trim: true },
      phone: { type: String, required: true, trim: true },
    },
    destination: { type: String, default: '', trim: true, maxlength: 120 },
    message: { type: String, default: '', maxlength: 1000 },
    acceptedTerms: { type: Boolean, default: false },
    user: { type: Schema.Types.ObjectId, ref: 'User', default: null },

    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    adminNotes: { type: String, default: '', maxlength: 2000 },
    statusHistory: {
      type: [
        {
          status: { type: String, enum: STATUSES },
          at: { type: Date, default: Date.now },
          _id: false,
        },
      ],
      default: [],
    },

    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { timestamps: true },
);

rentalRequestSchema.index({ status: 1, createdAt: -1 });
// Consulta de disponibilidade (sobreposição de datas por capa)
rentalRequestSchema.index({ item: 1, status: 1, pickupDate: 1, returnDate: 1 });

const RentalRequest: Model<IRentalRequest> =
  mongoose.models.RentalRequest ||
  mongoose.model<IRentalRequest>('RentalRequest', rentalRequestSchema);

export default RentalRequest;
