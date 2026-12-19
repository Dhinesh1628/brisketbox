import mongoose from 'mongoose';

// Website content the admin edits from the dashboard. One collection, told apart by `type`.
export const SITE_TYPES = ['section', 'post', 'job', 'team', 'client', 'testimonial', 'faq'];

const siteContentSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  type: { type: String, required: true, enum: SITE_TYPES, index: true },
  key: { type: String, default: '' }, // section name, or the address of a blog post
  title: { type: String, default: '' },
  summary: { type: String, default: '' },
  body: { type: String, default: '' },
  image: { type: String, default: '' },
  video: { type: String, default: '' }, // YouTube or video file address
  link: { type: String, default: '' },
  location: { type: String, default: '' },
  tag: { type: String, default: '' }, // category, job type, or a person's role
  rating: { type: Number, default: 0 },
  order: { type: Number, default: 0 },
  published: { type: Boolean, default: false }
}, { timestamps: true });

const siteImageSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  data: { type: String, required: true }
}, { timestamps: true });

const jobApplicationSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  jobId: { type: String, default: '' },
  jobTitle: { type: String, default: '' },
  name: String,
  email: String,
  phone: String,
  resumeLink: String,
  message: String,
  status: { type: String, enum: ['NEW', 'REVIEWED'], default: 'NEW' }
}, { timestamps: true });

export const SiteContent = mongoose.models.SiteContent || mongoose.model('SiteContent', siteContentSchema);
export const SiteImage = mongoose.models.SiteImage || mongoose.model('SiteImage', siteImageSchema);
export const JobApplication = mongoose.models.JobApplication || mongoose.model('JobApplication', jobApplicationSchema);
