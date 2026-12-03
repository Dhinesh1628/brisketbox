import mongoose from 'mongoose';

// Apartment group order: neighbours in one building order separately (each pays for their own
// order) but share one delivery slot, shop and rider, and pay the lower group delivery fee.
const groupOrderSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  code: { type: String, required: true, unique: true, index: true },
  organiserId: { type: String, required: true, index: true },
  organiserFirstName: { type: String, default: '' },
  building: { type: String, required: true },
  pincode: { type: String, required: true },
  city: { type: String, default: 'Bengaluru' },
  slotId: { type: String, required: true },
  slotLabel: { type: String, default: '' },
  closesAt: { type: Date, required: true },
  partnerId: { type: String, default: null },
  partnerName: { type: String, default: null },
  riderId: { type: String, default: null },
  maxMembers: { type: Number, default: 15 },
  status: { type: String, enum: ['open', 'closed'], default: 'open' }
}, { timestamps: true });

export const GroupOrder = mongoose.models.GroupOrder || mongoose.model('GroupOrder', groupOrderSchema);
