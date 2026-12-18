import mongoose from 'mongoose';
import {
  ALLOWED_CATEGORIES,
  ALLOWED_LANGUAGES,
  ALLOWED_REGIONS
} from '../config/categories.js';

const sourceSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  url: { type: String, required: true, trim: true },
  rssUrl: { type: String, required: true, unique: true, trim: true },
  language: { type: String, required: true, enum: ALLOWED_LANGUAGES },
  region: { type: String, required: true, enum: ALLOWED_REGIONS },
  category: { type: String, required: true, enum: ALLOWED_CATEGORIES },
  sourceType: {
    type: String,
    required: true,
    enum: ['official', 'agency', 'outlet']
  },
  active: { type: Boolean, default: true },
  summaryAllowed: { type: Boolean, default: false },
  healthTrusted: { type: Boolean, default: false },
  lastFetchedAt: { type: Date, default: null },
  lastStatus: { type: String, enum: ['ok', 'error'], default: null },
  lastError: { type: String, default: null },
  consecutiveFailures: { type: Number, min: 0, default: 0 }
});

export default mongoose.model('Source', sourceSchema);
