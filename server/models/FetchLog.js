import mongoose from 'mongoose';

const fetchLogSchema = new mongoose.Schema({
  sourceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Source',
    required: true
  },
  startedAt: { type: Date, required: true, default: Date.now },
  durationMs: { type: Number, required: true, min: 0 },
  status: { type: String, required: true, enum: ['ok', 'error'] },
  itemsSeen: { type: Number, required: true, min: 0, default: 0 },
  itemsNew: { type: Number, required: true, min: 0, default: 0 },
  error: { type: String, maxlength: 300, default: null }
});

fetchLogSchema.index(
  { startedAt: 1 },
  { expireAfterSeconds: 30 * 24 * 60 * 60 }
);

export default mongoose.model('FetchLog', fetchLogSchema);
