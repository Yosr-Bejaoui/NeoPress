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
  promptVersion: { type: String, default: null },
  sourceItemIds: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'FeedItem' }],
    default: []
  },
  sourceHash: { type: String, default: null },
  verified: { type: Boolean, default: false },
  attempts: { type: Number, min: 0, default: 0 },
  reason: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: null }
});

summarySchema.index({ storyId: 1, language: 1 }, { unique: true });

export default mongoose.model('Summary', summarySchema);
