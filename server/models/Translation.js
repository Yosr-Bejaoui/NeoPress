import mongoose from 'mongoose';
import { ALLOWED_LANGUAGES } from '../config/categories.js';

const translationSchema = new mongoose.Schema({
  entityType: {
    type: String,
    required: true,
    enum: ['story', 'article'],
    default: 'story'
  },
  entityId: {
    type: String,
    required: true,
    trim: true
  },
  targetLang: {
    type: String,
    required: true,
    enum: ALLOWED_LANGUAGES
  },
  sourceLang: {
    type: String,
    default: 'auto'
  },
  title: {
    type: String,
    default: ''
  },
  excerpt: {
    type: String,
    default: ''
  },
  description: {
    type: String,
    default: ''
  },
  paragraphs: {
    type: [String],
    default: []
  },
  provider: {
    type: String,
    default: 'gtx'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

translationSchema.index({ entityType: 1, entityId: 1, targetLang: 1 }, { unique: true });

export default mongoose.model('Translation', translationSchema);
