import express from 'express';
import {
  getStories,
  getStoriesByIds,
  getStoryImage,
  getStoryPreview,
  summarizeStory,
  translateStoryBatch
} from '../controllers/storyController.js';
import { validatePagination } from '../middleware/validation.js';
import { articleGenerationLimiter, translationBatchLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

router.get('/', validatePagination, getStories);
router.post('/by-ids', getStoriesByIds);
router.post('/translate-batch', translationBatchLimiter, translateStoryBatch);
router.get('/:id/image', getStoryImage);
router.get('/:id/preview', getStoryPreview);
router.post('/:id/summarize', articleGenerationLimiter, summarizeStory);

export default router;
