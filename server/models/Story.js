import mongoose from 'mongoose';
import {
  ALLOWED_CATEGORIES,
  ALLOWED_LANGUAGES,
  ALLOWED_REGIONS
} from '../config/categories.js';

const storySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  region: { type: String, required: true, enum: ALLOWED_REGIONS },
  category: { type: String, required: true, enum: ALLOWED_CATEGORIES },
  language: { type: String, required: true, enum: ALLOWED_LANGUAGES },
  firstSeenAt: { type: Date, required: true, default: Date.now },
  lastUpdatedAt: { type: Date, required: true, default: Date.now },
  itemCount: { type: Number, min: 0, default: 0 },
  sourceCount: { type: Number, min: 0, default: 0 }
});

export default mongoose.model('Story', storySchema);
