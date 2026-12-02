import mongoose from 'mongoose';

const userDocumentSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  docType: { 
    type: String, 
    enum: ['licenseDoc', 'rcDoc', 'selfie', 'fssaiDoc'], 
    required: true 
  },
  data: { type: String, required: true },
  contentType: { type: String, default: 'image/jpeg' },
  fileSize: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  // AI pre-check (Gemini), advisory only — an admin still makes every approve/reject decision.
  // null until the async check completes or if GEMINI_API_KEY isn't configured.
  aiVerification: { type: mongoose.Schema.Types.Mixed, default: null }
}, {
  timestamps: true,
  strict: true
});

export const UserDocument = mongoose.models.UserDocument || mongoose.model('UserDocument', userDocumentSchema);
