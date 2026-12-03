import mongoose from 'mongoose';

// A festival or event day (Bakrid, Sunday biryani special...) that customers can pre-book.
// Optionally gives its delivery slots a different capacity than normal days.
const specialDaySchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  date: { type: String, required: true, unique: true }, // YYYY-MM-DD (India time)
  name: { type: String, required: true },
  maxOrdersPerSlot: { type: Number, default: null },
  createdBy: { type: String, default: null }
}, { timestamps: true });

export const SpecialDay = mongoose.models.SpecialDay || mongoose.model('SpecialDay', specialDaySchema);
