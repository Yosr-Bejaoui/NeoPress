import mongoose from 'mongoose';
import { ALLOWED_LANGUAGES } from '../config/categories.js';

const digestSchema = new mongoose.Schema({
  dateKey: { type: String, required: true, trim: true },
  language: { type: String, required: true, enum: ALLOWED_LANGUAGES },
  messageId: { type: Number, default: null },
  messageIds: { type: [Number], default: [] },
  storyIds: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Story' }],
    default: []
  },
  postedAt: { type: Date, default: Date.now }
});

digestSchema.index({ dateKey: 1, language: 1 }, { unique: true });

export default mongoose.model('Digest', digestSchema);
