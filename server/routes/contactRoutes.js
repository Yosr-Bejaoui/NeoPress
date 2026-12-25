import express from 'express';
import { body } from 'express-validator';
import ContactMessage from '../models/ContactMessage.js';
import { adminAuthMiddleware } from '../middleware/authMiddleware.js';
import { contactLimiter } from '../middleware/rateLimiter.js';
import { handleValidationErrors, validateObjectId } from '../middleware/validation.js';
import { logger } from '../middleware/errorHandler.js';

const router = express.Router();

const validateContact = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage('Please enter your name (2–120 characters).'),
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please enter a valid email address.')
    .normalizeEmail(),
  body('message')
    .trim()
    .isLength({ min: 10, max: 3000 })
    .withMessage('Please write a message between 10 and 3,000 characters.'),
  body('website').optional().isString().isLength({ max: 200 }),
  handleValidationErrors
];

// Public contact form submission
router.post('/', contactLimiter, validateContact, async (req, res) => {
  try {
    // Honeypot field: silently accept bot submissions without storing them
    if (req.body.website && String(req.body.website).trim().length > 0) {
      return res.status(201).json({
        success: true,
        message: 'Thank you for your message. Our editorial desk has received it.'
      });
    }

    const { name, email, message } = req.body;
    await ContactMessage.create({ name, email, message });

    return res.status(201).json({
      success: true,
      message: 'Thank you for your message. Our editorial desk has received it.'
    });
  } catch (error) {
    logger.error('Failed to save contact message:', error?.message || 'Unknown error');
    return res.status(500).json({
      success: false,
      message: 'Could not send your message right now. Please try again later.'
    });
  }
});

// Admin inbox endpoints
router.get('/', adminAuthMiddleware, async (req, res) => {
  try {
    const status = String(req.query.status || '').trim();
    const filter = ['new', 'read', 'archived'].includes(status) ? { status } : {};
    const messages = await ContactMessage.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.json({ success: true, messages });
  } catch (error) {
    logger.error('Failed to list contact messages:', error?.message || 'Unknown error');
    return res.status(500).json({ success: false, message: 'Failed to load messages.' });
  }
});

router.patch(
  '/:id',
  adminAuthMiddleware,
  validateObjectId,
  body('status').isIn(['new', 'read', 'archived']).withMessage('Invalid status'),
  handleValidationErrors,
  async (req, res) => {
    try {
      const updated = await ContactMessage.findByIdAndUpdate(
        req.params.id,
        { $set: { status: req.body.status } },
        { new: true }
      ).lean();
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Message not found.' });
      }
      return res.json({ success: true, message: updated });
    } catch (error) {
      logger.error('Failed to update contact message:', error?.message || 'Unknown error');
      return res.status(500).json({ success: false, message: 'Failed to update message.' });
    }
  }
);

export default router;
