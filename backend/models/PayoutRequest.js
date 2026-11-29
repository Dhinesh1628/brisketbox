import mongoose from 'mongoose';

const payoutRequestSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  partnerId: { type: String, required: true, index: true },
  partnerName: { type: String, default: '' },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, default: 'INR' },
  bankName: { type: String, default: '' },
  bankAccountNumber: { type: String, default: '' },
  bankIfsc: { type: String, default: '' },
  upiId: { type: String, default: '' },
  status: { 
    type: String, 
    enum: ['PENDING', 'APPROVED', 'REJECTED', 'PROCESSED'], 
    default: 'PENDING', 
    index: true 
  },
  adminNotes: { type: String, default: '' },
  // Manual settlement: the UPI/bank reference of the transfer the admin made, and who recorded it
  paymentReference: { type: String, default: '' },
  processedBy: { type: String, default: '' },
  processedAt: { type: Date, default: null }
}, {
  timestamps: true,
  strict: true
});

payoutRequestSchema.index({ partnerId: 1, createdAt: -1 });

export const PayoutRequest = mongoose.models.PayoutRequest || mongoose.model('PayoutRequest', payoutRequestSchema);
