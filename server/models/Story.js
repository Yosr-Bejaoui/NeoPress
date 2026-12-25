import mongoose from 'mongoose';
import {
  ALLOWED_CATEGORIES,
  ALLOWED_LANGUAGES,
  ALLOWED_REGIONS,
  ALLOWED_STORY_TOPICS
} from '../config/categories.js';

const storySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  region: { type: String, required: true, enum: ALLOWED_REGIONS },
  category: { type: String, required: true, enum: ALLOWED_CATEGORIES },
  language: { type: String, required: true, enum: ALLOWED_LANGUAGES },
  languages: { type: [String], enum: ALLOWED_LANGUAGES, default: [] },
  firstSeenAt: { type: Date, required: true, default: Date.now },
  lastUpdatedAt: { type: Date, required: true, default: Date.now },
  itemCount: { type: Number, min: 0, default: 0 },
  sourceCount: { type: Number, min: 0, default: 0 },
  cohesion: { type: Number, min: -1, max: 1, default: null },
  topic: { type: String, enum: ALLOWED_STORY_TOPICS, default: null },
  summaryMode: {
    type: String,
    enum: ['summary', 'headline_only'],
    default: null
  },
  headlineOnlyReason: { type: String, default: null },
  imageUrl: { type: String, default: null },
  hidden: { type: Boolean, default: false },
  pinned: { type: Boolean, default: false },
  editorialNote: { type: String, default: null, maxlength: 500 }
});

export default mongoose.model('Story', storySchema);
