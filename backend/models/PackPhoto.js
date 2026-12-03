import mongoose from 'mongoose';

// Photo of a packed order, taken by the shop at the scale. Stored as a compressed image data URI
// (about 100-250 KB) and served by its random id, so links cannot be guessed.
const packPhotoSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  orderId: { type: String, required: true, index: true },
  partnerId: { type: String, default: null },
  mimeType: { type: String, required: true },
  data: { type: String, required: true }
}, { timestamps: true });

export const PackPhoto = mongoose.models.PackPhoto || mongoose.model('PackPhoto', packPhotoSchema);
