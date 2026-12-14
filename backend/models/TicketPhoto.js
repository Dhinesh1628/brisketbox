import mongoose from 'mongoose';

// Photo a customer attached to a support ticket. Stored as a compressed image data URI and served
// by its random id, so links cannot be guessed.
const ticketPhotoSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  ticketId: { type: String, required: true, index: true },
  data: { type: String, required: true }
}, { timestamps: true });

export const TicketPhoto = mongoose.models.TicketPhoto || mongoose.model('TicketPhoto', ticketPhotoSchema);
