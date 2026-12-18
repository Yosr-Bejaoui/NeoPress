import mongoose from 'mongoose';
import {
  ALLOWED_CATEGORIES,
  ALLOWED_LANGUAGES,
  ALLOWED_REGIONS
} from '../config/categories.js';
import { canonicalUrl } from '../utils/normalizeUrl.js';

const feedItemSchema = new mongoose.Schema({
  sourceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Source',
    required: true
  },
  url: { type: String, required: true, trim: true },
  canonicalUrl: { type: String, required: true, trim: true },
  title: { type: String, required: true, trim: true },
  snippet: { type: String, maxlength: 500, default: '' },
  publishedAt: { type: Date, default: null },
  language: { type: String, required: true, enum: ALLOWED_LANGUAGES },
  region: { type: String, required: true, enum: ALLOWED_REGIONS },
  category: { type: String, required: true, enum: ALLOWED_CATEGORIES },
  fetchedAt: { type: Date, default: Date.now },
  embedding: { type: [Number], default: undefined, select: false },
  embeddingModel: { type: String, default: null },
  embeddedAt: { type: Date, default: null },
  storyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Story',
    default: null
  }
});

feedItemSchema.pre('validate', function () {
  if (this.url) {
    this.canonicalUrl = canonicalUrl(this.url);
  }
});

feedItemSchema.index({ canonicalUrl: 1 }, { unique: true });
feedItemSchema.index({ publishedAt: -1 });
feedItemSchema.index({ storyId: 1 });

export default mongoose.model('FeedItem', feedItemSchema);
