import express from 'express';
import { adminAuthMiddleware } from '../middleware/authMiddleware.js';
import {
  getAdminOverview,
  getAdminStories,
  getAdminStoryDetail,
  updateAdminStory,
  updateStoryTranslation,
  retranslateAdminStory,
  unlinkFeedItem,
  bulkUpdateAdminStories,
  deleteAdminStory,
  getAdminSources,
  createAdminSource,
  updateAdminSource,
  deleteAdminSource,
  triggerTranslationWarm
} from '../controllers/adminNewsroomController.js';

const router = express.Router();

router.use(adminAuthMiddleware);

router.get('/overview', getAdminOverview);

router.get('/stories', getAdminStories);
router.post('/stories/bulk', bulkUpdateAdminStories);
router.get('/stories/:id', getAdminStoryDetail);
router.patch('/stories/:id', updateAdminStory);
router.delete('/stories/:id', deleteAdminStory);
router.patch('/stories/:id/translations/:lang', updateStoryTranslation);
router.post('/stories/:id/retranslate', retranslateAdminStory);
router.delete('/stories/:id/items/:itemId', unlinkFeedItem);

router.get('/sources', getAdminSources);
router.post('/sources', createAdminSource);
router.patch('/sources/:id', updateAdminSource);
router.put('/sources/:id', updateAdminSource);
router.delete('/sources/:id', deleteAdminSource);

router.post('/translations/warm', triggerTranslationWarm);

export default router;
