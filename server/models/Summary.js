import mongoose from 'mongoose';
import { ALLOWED_LANGUAGES } from '../config/categories.js';

const summarySchema = new mongoose.Schema({
  storyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Story',
    required: true
  },
  language: { type: String, required: true, enum: ALLOWED_LANGUAGES },
  text: { type: String, required: true },
  status: {
    type: String,
    required: true,
    enum: ['pending', 'ok', 'failed', 'headline_only'],
    default: 'pending'
  },
  model: { type: String, default: null },
  createdAt: { type: Date, default: Date.now }
});

summarySchema.index({ storyId: 1, language: 1 }, { unique: true });

export default mongoose.model('Summary', summarySchema);
