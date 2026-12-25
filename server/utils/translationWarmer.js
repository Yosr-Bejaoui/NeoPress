import mongoose from 'mongoose';
import Story from '../models/Story.js';
import FeedItem from '../models/FeedItem.js';
import Translation from '../models/Translation.js';
import { ALLOWED_LANGUAGES } from '../config/categories.js';
import {
  batchTranslateAndSave,
  isBadCachedTranslation,
  isStaleExcerptTranslation,
  needsTranslationForTarget
} from './translator.js';

let isWarming = false;
let lastWarmAt = 0;
let cleanedBadRows = false;
const MIN_WARM_INTERVAL_MS = 30 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const cleanupStaleUntranslatedDocs = async () => {
  if (cleanedBadRows) return;
  cleanedBadRows = true;
  try {
    await Translation.deleteMany({
      targetLang: { $in: ['en', 'fr'] },
      $or: [
        { title: /[\u0600-\u06FF]{2,}/ },
        { excerpt: /[\u0600-\u06FF]{2,}/ }
      ]
    });
  } catch {
    // Non-fatal cleanup
  }
};

const buildEntriesForStories = async (stories) => {
  if (!stories || stories.length === 0) return [];
  const storyIds = stories.map((s) => s._id);
  const feedItems = await FeedItem.find({ storyId: { $in: storyIds } })
    .select('storyId snippet language publishedAt')
    .sort({ publishedAt: -1 })
    .lean();

  const itemsByStory = new Map();
  for (const fi of feedItems) {
    const key = String(fi.storyId);
    const list = itemsByStory.get(key) || [];
    list.push(fi);
    itemsByStory.set(key, list);
  }

  return stories.map((story) => {
    const key = String(story._id);
    const title = String(story.title || '').trim();
    const list = itemsByStory.get(key) || [];
    const isUsable = (fi) => {
      const clean = String(fi.snippet || '').trim();
      return clean.length >= 20 && clean.toLowerCase() !== title.toLowerCase();
    };
    const chosen = list.find((fi) => fi.language === story.language && isUsable(fi)) || list.find(isUsable);
    const excerpt = chosen ? String(chosen.snippet).trim() : '';

    return {
      responseKey: key,
      entityType: 'story',
      entityId: key,
      sourceLang: story.language,
      title,
      excerpt
    };
  });
};

export const warmRecentTranslations = async ({ limit = 150, waveSize = 15 } = {}) => {
  if (isWarming) return;
  if (mongoose.connection.readyState !== 1) return;
  const now = Date.now();
  if (now - lastWarmAt < MIN_WARM_INTERVAL_MS) return;

  isWarming = true;
  lastWarmAt = now;
  try {
    await cleanupStaleUntranslatedDocs();

    const stories = await Story.find({})
      .select('title language lastUpdatedAt')
      .sort({ lastUpdatedAt: -1 })
      .limit(limit)
      .lean();

    if (stories.length === 0) return;

    const entries = await buildEntriesForStories(stories);

    // Pre-fetch existing translations in bulk so we ONLY send truly missing stories
    const storyIds = entries.map((e) => e.entityId);
    const existingDocs = await Translation.find({
      entityType: 'story',
      entityId: { $in: storyIds }
    })
      .select('entityId targetLang title excerpt')
      .lean();

    const cacheByKey = new Map();
    for (const doc of existingDocs) {
      cacheByKey.set(`${doc.entityId}:${doc.targetLang}`, doc);
    }

    // Prioritize English first, then French, then Arabic with gentle pacing to avoid 429s
    for (const lang of ['en', 'fr', 'ar']) {
      if (!ALLOWED_LANGUAGES.includes(lang)) continue;
      const missing = entries.filter((entry) => {
        const needsTitle = entry.sourceLang !== lang || needsTranslationForTarget(entry.title, lang);
        const needsExcerpt = Boolean(entry.excerpt) && (entry.sourceLang !== lang || needsTranslationForTarget(entry.excerpt, lang));
        if (!needsTitle && !needsExcerpt) return false;

        const cached = cacheByKey.get(`${entry.entityId}:${lang}`);
        if (!cached) return true;
        if (
          needsTitle &&
          (!cached.title || isBadCachedTranslation(entry.title, cached.title, entry.sourceLang, lang))
        ) {
          return true;
        }
        if (
          needsExcerpt &&
          (!cached.excerpt ||
            isBadCachedTranslation(entry.excerpt, cached.excerpt, entry.sourceLang, lang) ||
            isStaleExcerptTranslation(entry.excerpt, cached.excerpt))
        ) {
          return true;
        }
        return false;
      });

      for (let i = 0; i < missing.length; i += waveSize) {
        if (mongoose.connection.readyState !== 1) return;
        const slice = missing.slice(i, i + waveSize);
        await batchTranslateAndSave(slice, lang);
        await sleep(300);
      }
    }
  } catch (err) {
    console.warn('⚠️ Translation warmer paused:', err?.message || err);
  } finally {
    isWarming = false;
  }
};

export const scheduleBackgroundWarm = (delayMs = 1500) => {
  setTimeout(() => {
    warmRecentTranslations({ limit: 300, waveSize: 15 }).catch(() => {});
  }, delayMs);
};
