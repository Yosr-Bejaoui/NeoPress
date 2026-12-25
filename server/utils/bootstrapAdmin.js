import Admin from '../models/Admin.js';
import { logger } from '../middleware/errorHandler.js';

export const ensureBootstrapAdmin = async () => {
  const fullName = String(process.env.DEFAULT_ADMIN_NAME || '').trim();
  const email = String(process.env.DEFAULT_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.DEFAULT_ADMIN_PASSWORD || '');

  if (!fullName || !email || !password) {
    return;
  }

  try {
    const existingCount = await Admin.countDocuments({});
    if (existingCount > 0) {
      return;
    }

    if (!email.includes('@') || password.length < 12) {
      logger.warn(
        'Bootstrap admin skipped: DEFAULT_ADMIN_EMAIL must be valid and DEFAULT_ADMIN_PASSWORD must be at least 12 characters.'
      );
      return;
    }

    await new Admin({ fullName, email, password }).save();
    logger.info('Bootstrap admin account created from environment variables.');
  } catch (error) {
    logger.warn('Bootstrap admin check failed:', error?.message || 'Unknown error');
  }
};
