import mongoose from 'mongoose';

const alertSchema = new mongoose.Schema({
  workflow: { type: String, required: true, unique: true, trim: true },
  lastAlertAt: { type: Date, required: true, default: Date.now }
});

export default mongoose.model('Alert', alertSchema);
