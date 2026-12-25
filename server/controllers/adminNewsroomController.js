import mongoose from 'mongoose';
import Story from '../models/Story.js';
import Source from '../models/Source.js';
import FeedItem from '../models/FeedItem.js';
import Translation from '../models/Translation.js';
import {
  ALLOWED_CATEGORIES,
  ALLOWED_LANGUAGES,
  ALLOWED_REGIONS
} from '../config/categories.js';
import { classifyStoryCategory } from '../utils/topicClassifier.js';
import { warmRecentTranslations } from '../utils/translationWarmer.js';
import { batchTranslateAndSave } from '../utils/translator.js';

const ALLOWED_SOURCE_TYPES = Object.freeze(['official', 'agency', 'outlet']);
const DAY_MS = 24 * 60 * 60 * 1000;

const escapeRegex = (value) =>
  String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isValidObjectId = (id) =>
  typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);

const isValidHttpUrl = (value) => {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const toDayKey = (date) => {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

let lastManualWarmAt = 0;
const MANUAL_WARM_COOLDOWN_MS = 30 * 1000;

const pickBestSnippetForItems = (items = [], storyLanguage, storyTitle) => {
  const cleanTitle = String(storyTitle || '').trim().toLowerCase();
  const isUsable = (fi) => {
    const clean = String(fi.snippet || '').trim();
    return clean.length >= 20 && clean.toLowerCase() !== cleanTitle;
  };
  const chosen =
    items.find((fi) => fi.language === storyLanguage && isUsable(fi)) ||
    items.find(isUsable);
  return chosen ? String(chosen.snippet).trim() : '';
};

const serializeStoryRow = (s, cachedFlags = { en: false, fr: false, ar: false }) => ({
  id: String(s._id),
  title: s.title,
  region: s.region,
  category: s.category,
  effectiveCategory: classifyStoryCategory(s),
  topic: s.topic || null,
  language: s.language,
  languages: Array.isArray(s.languages) ? s.languages : [],
  sourceCount: s.sourceCount || 0,
  itemCount: s.itemCount || 0,
  firstSeenAt: s.firstSeenAt,
  lastUpdatedAt: s.lastUpdatedAt,
  imageUrl: s.imageUrl || null,
  hasImage: Boolean(s.imageUrl),
  hidden: Boolean(s.hidden),
  pinned: Boolean(s.pinned),
  editorialNote: s.editorialNote || null,
  translations: {
    en: s.language === 'en' || cachedFlags.en,
    fr: s.language === 'fr' || cachedFlags.fr,
    ar: s.language === 'ar' || cachedFlags.ar
  }
});

const serializeSource = (src, stats = { count: 0, latestPublishedAt: null }) => ({
  id: String(src._id),
  name: src.name,
  url: src.url,
  rssUrl: src.rssUrl,
  language: src.language,
  region: src.region,
  category: src.category,
  sourceType: src.sourceType,
  active: Boolean(src.active),
  summaryAllowed: Boolean(src.summaryAllowed),
  healthTrusted: Boolean(src.healthTrusted),
  lastFetchedAt: src.lastFetchedAt || null,
  lastStatus: src.lastStatus || null,
  lastError: src.lastError || null,
  consecutiveFailures: src.consecutiveFailures || 0,
  itemCount: stats.count,
  latestPublishedAt: stats.latestPublishedAt
});

export const getAdminOverview = async (req, res) => {
  try {
    const [
      totalStories,
      hiddenCount,
      pinnedCount,
      withImageCount,
      multiSourceStories,
      totalFeedItems,
      totalSources,
      activeSources,
      failingSources,
      regionAgg,
      translationAgg,
      latestSourceFetch,
      allStories,
      recentStories,
      failingSourcesDocs,
      sourceItemAgg,
      allSourcesList
    ] = await Promise.all([
      Story.countDocuments({}),
      Story.countDocuments({ hidden: true }),
      Story.countDocuments({ pinned: true, hidden: { $ne: true } }),
      Story.countDocuments({ imageUrl: { $type: 'string', $ne: '' } }),
      Story.countDocuments({ sourceCount: { $gte: 2 } }),
      FeedItem.countDocuments({}),
      Source.countDocuments({}),
      Source.countDocuments({ active: true }),
      Source.countDocuments({
        $or: [{ lastStatus: 'error' }, { consecutiveFailures: { $gt: 0 } }]
      }),
      Story.aggregate([{ $group: { _id: '$region', count: { $sum: 1 } } }]),
      Translation.aggregate([
        { $match: { entityType: 'story', targetLang: { $in: ALLOWED_LANGUAGES } } },
        { $group: { _id: '$targetLang', count: { $sum: 1 } } }
      ]),
      Source.findOne({ lastFetchedAt: { $ne: null } })
        .sort({ lastFetchedAt: -1 })
        .select('lastFetchedAt')
        .lean(),
      Story.find({})
        .select('title region category topic language lastUpdatedAt hidden imageUrl')
        .lean(),
      Story.find({})
        .sort({ lastUpdatedAt: -1 })
        .limit(8)
        .select('title region category topic language sourceCount itemCount lastUpdatedAt hidden pinned imageUrl')
        .lean(),
      Source.find({
        $or: [{ lastStatus: 'error' }, { consecutiveFailures: { $gt: 0 } }]
      })
        .sort({ consecutiveFailures: -1, lastFetchedAt: -1 })
        .limit(6)
        .select('name region language lastError consecutiveFailures lastFetchedAt active')
        .lean(),
      FeedItem.aggregate([
        { $group: { _id: '$sourceId', count: { $sum: 1 }, latestPublishedAt: { $max: '$publishedAt' } } },
        { $sort: { count: -1 } },
        { $limit: 8 }
      ]),
      Source.find({}).select('name region language active lastStatus lastFetchedAt').lean()
    ]);

    const regions = { tunisia: 0, world: 0 };
    for (const row of regionAgg) {
      if (row._id && Object.prototype.hasOwnProperty.call(regions, row._id)) {
        regions[row._id] = row.count;
      }
    }

    const categoryMap = new Map(ALLOWED_CATEGORIES.map((c) => [c, 0]));
    const languageMap = new Map(ALLOWED_LANGUAGES.map((l) => [l, 0]));
    let newestTs = 0;

    for (const s of allStories) {
      const cat = classifyStoryCategory(s);
      categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
      if (languageMap.has(s.language)) {
        languageMap.set(s.language, (languageMap.get(s.language) || 0) + 1);
      }
      const ts = s.lastUpdatedAt ? new Date(s.lastUpdatedAt).getTime() : 0;
      if (ts > newestTs) newestTs = ts;
    }

    // Build 7-day ingestion series anchored to the newest story date so chart stays informative
    const anchorDate = newestTs ? new Date(newestTs) : new Date();
    const anchorDayStart = new Date(Date.UTC(
      anchorDate.getUTCFullYear(),
      anchorDate.getUTCMonth(),
      anchorDate.getUTCDate()
    ));

    const activityMap = new Map();
    for (let i = 6; i >= 0; i -= 1) {
      const day = new Date(anchorDayStart.getTime() - i * DAY_MS);
      const key = toDayKey(day);
      activityMap.set(key, {
        date: key,
        label: day.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
        tunisia: 0,
        world: 0,
        total: 0
      });
    }

    let storiesLatest24h = 0;
    let storiesLatest7d = 0;
    const latest24hStoryIds = [];
    const latest24hLangs = new Map();

    for (const s of allStories) {
      const ts = s.lastUpdatedAt ? new Date(s.lastUpdatedAt).getTime() : 0;
      if (!ts) continue;
      if (newestTs && newestTs - ts <= DAY_MS) {
        storiesLatest24h += 1;
        if (!s.hidden) {
          latest24hStoryIds.push(String(s._id));
          latest24hLangs.set(String(s._id), s.language);
        }
      }
      if (newestTs && newestTs - ts <= 7 * DAY_MS) {
        storiesLatest7d += 1;
      }
      const key = toDayKey(ts);
      const bucket = activityMap.get(key);
      if (bucket) {
        if (s.region === 'tunisia') bucket.tunisia += 1;
        else bucket.world += 1;
        bucket.total += 1;
      }
    }

    // Check translation readiness for the latest 24h edition
    const editionTranslations = latest24hStoryIds.length
      ? await Translation.find({
          entityType: 'story',
          entityId: { $in: latest24hStoryIds },
          targetLang: { $in: ALLOWED_LANGUAGES }
        })
          .select('entityId targetLang title')
          .lean()
      : [];

    const editionCovered = { en: new Set(), fr: new Set(), ar: new Set() };
    for (const [id, lang] of latest24hLangs.entries()) {
      if (editionCovered[lang]) editionCovered[lang].add(id);
    }
    for (const tr of editionTranslations) {
      if (tr.title && editionCovered[tr.targetLang]) {
        editionCovered[tr.targetLang].add(tr.entityId);
      }
    }

    const categories = Array.from(categoryMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    const translationCounts = new Map(ALLOWED_LANGUAGES.map((l) => [l, 0]));
    for (const row of translationAgg) {
      if (translationCounts.has(row._id)) {
        translationCounts.set(row._id, row.count);
      }
    }

    const translations = ALLOWED_LANGUAGES.map((lang) => {
      const cached = translationCounts.get(lang) || 0;
      const nativeCount = languageMap.get(lang) || 0;
      const covered = Math.min(totalStories, nativeCount + cached);
      const coveragePct = totalStories > 0 ? Math.round((covered / totalStories) * 100) : 0;
      const editionTotal = latest24hStoryIds.length;
      const editionCount = editionCovered[lang]?.size || 0;
      const editionPct = editionTotal > 0 ? Math.round((editionCount / editionTotal) * 100) : 0;
      return {
        language: lang,
        cached,
        native: nativeCount,
        covered,
        coveragePct,
        editionCovered: editionCount,
        editionTotal,
        editionPct
      };
    });

    const missingImageCount = Math.max(0, totalStories - withImageCount);
    const photoPct = totalStories > 0 ? Math.round((withImageCount / totalStories) * 100) : 0;

    const avgTranslationPct = translations.length
      ? Math.round(translations.reduce((acc, t) => acc + t.coveragePct, 0) / translations.length)
      : 0;

    const sourceById = new Map(allSourcesList.map((s) => [String(s._id), s]));
    const staleThreshold = Date.now() - 24 * 60 * 60 * 1000;
    const staleSourcesCount = allSourcesList.filter(
      (s) => s.active && (!s.lastFetchedAt || new Date(s.lastFetchedAt).getTime() < staleThreshold)
    ).length;

    const topSources = sourceItemAgg
      .map((row) => {
        const meta = sourceById.get(String(row._id));
        if (!meta) return null;
        return {
          id: String(meta._id),
          name: meta.name,
          region: meta.region,
          language: meta.language,
          active: Boolean(meta.active),
          lastStatus: meta.lastStatus || null,
          itemCount: row.count || 0
        };
      })
      .filter(Boolean)
      .slice(0, 6);

    const formattedRecent = recentStories.map((s) => ({
      id: String(s._id),
      title: s.title,
      region: s.region,
      category: classifyStoryCategory(s),
      storedCategory: s.category,
      language: s.language,
      sourceCount: s.sourceCount || 0,
      itemCount: s.itemCount || 0,
      hasImage: Boolean(s.imageUrl),
      hidden: Boolean(s.hidden),
      pinned: Boolean(s.pinned),
      lastUpdatedAt: s.lastUpdatedAt
    }));

    const hoursSinceLastStory = newestTs
      ? Math.max(0, Math.round((Date.now() - newestTs) / (60 * 60 * 1000)))
      : null;

    return res.json({
      success: true,
      overview: {
        totals: {
          stories: totalStories,
          visibleStories: Math.max(0, totalStories - hiddenCount),
          hiddenStories: hiddenCount,
          pinnedStories: pinnedCount,
          storiesLatest24h,
          storiesLatest7d,
          multiSourceStories,
          feedItems: totalFeedItems,
          sources: totalSources,
          activeSources,
          failingSources,
          staleSourcesCount
        },
        photoCoverage: {
          withImage: withImageCount,
          missingImage: missingImageCount,
          pct: photoPct
        },
        translationAvgPct: avgTranslationPct,
        regions,
        categories,
        translations,
        dailyActivity: Array.from(activityMap.values()),
        failingSourcesList: failingSourcesDocs.map((s) => ({
          id: String(s._id),
          name: s.name,
          region: s.region,
          language: s.language,
          active: Boolean(s.active),
          consecutiveFailures: s.consecutiveFailures || 0,
          lastError: s.lastError || null,
          lastFetchedAt: s.lastFetchedAt || null
        })),
        topSources,
        recentStories: formattedRecent,
        newestStoryAt: newestTs ? new Date(newestTs).toISOString() : null,
        hoursSinceLastStory,
        lastSourceFetchAt: latestSourceFetch?.lastFetchedAt || null
      }
    });
  } catch (error) {
    console.error('Error loading admin overview:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load newsroom overview'
    });
  }
};

export const getAdminStories = async (req, res) => {
  try {
    const pageRaw = Number.parseInt(req.query.page, 10);
    const limitRaw = Number.parseInt(req.query.limit, 10);
    const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 100) : 25;

    const filter = {};

    const region = typeof req.query.region === 'string' ? req.query.region.trim().toLowerCase() : '';
    if (region && region !== 'all') {
      if (!ALLOWED_REGIONS.includes(region)) {
        return res.status(400).json({ success: false, message: 'Invalid region filter' });
      }
      filter.region = region;
    }

    const language = typeof req.query.language === 'string' ? req.query.language.trim().toLowerCase() : '';
    if (language && language !== 'all') {
      if (!ALLOWED_LANGUAGES.includes(language)) {
        return res.status(400).json({ success: false, message: 'Invalid language filter' });
      }
      filter.language = language;
    }

    const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
    if (category && category !== 'all') {
      if (!ALLOWED_CATEGORIES.includes(category)) {
        return res.status(400).json({ success: false, message: 'Invalid category filter' });
      }
      filter.category = category;
    }

    const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : 'all';
    if (status === 'hidden') {
      filter.hidden = true;
    } else if (status === 'visible') {
      filter.hidden = { $ne: true };
    } else if (status === 'pinned') {
      filter.pinned = true;
    }

    const image = typeof req.query.image === 'string' ? req.query.image.trim().toLowerCase() : 'all';
    if (image === 'missing') {
      filter.$or = [{ imageUrl: null }, { imageUrl: '' }, { imageUrl: { $exists: false } }];
    } else if (image === 'with') {
      filter.imageUrl = { $type: 'string', $ne: '' };
    }

    if (req.query.multiSource === 'true') {
      filter.sourceCount = { $gte: 2 };
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    if (q) {
      filter.title = { $regex: escapeRegex(q), $options: 'i' };
    }

    const skip = (page - 1) * limit;
    const [total, stories] = await Promise.all([
      Story.countDocuments(filter),
      Story.find(filter)
        .sort({ pinned: -1, lastUpdatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('title region category topic language languages sourceCount itemCount firstSeenAt lastUpdatedAt imageUrl hidden pinned editorialNote')
        .lean()
    ]);

    const storyIds = stories.map((s) => String(s._id));
    const trDocs = storyIds.length
      ? await Translation.find({
          entityType: 'story',
          entityId: { $in: storyIds },
          targetLang: { $in: ALLOWED_LANGUAGES }
        })
          .select('entityId targetLang title')
          .lean()
      : [];

    const trByStory = new Map();
    for (const doc of trDocs) {
      if (!doc.title) continue;
      const flags = trByStory.get(doc.entityId) || { en: false, fr: false, ar: false };
      if (Object.prototype.hasOwnProperty.call(flags, doc.targetLang)) {
        flags[doc.targetLang] = true;
      }
      trByStory.set(doc.entityId, flags);
    }

    return res.json({
      success: true,
      stories: stories.map((s) => serializeStoryRow(s, trByStory.get(String(s._id)))),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (error) {
    console.error('Error listing admin stories:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch stories'
    });
  }
};

export const getAdminStoryDetail = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid story ID' });
    }

    const story = await Story.findById(id).lean();
    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found' });
    }

    const [feedItems, trDocs] = await Promise.all([
      FeedItem.find({ storyId: story._id })
        .sort({ publishedAt: -1 })
        .select('sourceId url title snippet language publishedAt fetchedAt')
        .lean(),
      Translation.find({
        entityType: 'story',
        entityId: String(story._id),
        targetLang: { $in: ALLOWED_LANGUAGES }
      })
        .select('targetLang title excerpt provider updatedAt')
        .lean()
    ]);

    const sourceIds = [...new Set(feedItems.map((fi) => String(fi.sourceId)).filter(Boolean))];
    const sources = sourceIds.length
      ? await Source.find({ _id: { $in: sourceIds } }).select('name region language').lean()
      : [];
    const sourceMap = new Map(sources.map((s) => [String(s._id), s]));

    const translations = {};
    for (const lang of ALLOWED_LANGUAGES) {
      const doc = trDocs.find((t) => t.targetLang === lang);
      translations[lang] = doc
        ? {
            title: doc.title || '',
            excerpt: doc.excerpt || '',
            provider: doc.provider || 'auto',
            updatedAt: doc.updatedAt || null
          }
        : null;
    }

    const cachedFlags = {
      en: Boolean(translations.en?.title),
      fr: Boolean(translations.fr?.title),
      ar: Boolean(translations.ar?.title)
    };

    return res.json({
      success: true,
      story: serializeStoryRow(story, cachedFlags),
      translations,
      feedItems: feedItems.map((fi) => {
        const src = sourceMap.get(String(fi.sourceId));
        return {
          id: String(fi._id),
          sourceId: String(fi.sourceId),
          sourceName: src?.name || 'Unknown Source',
          url: fi.url,
          title: fi.title,
          snippet: fi.snippet || '',
          language: fi.language,
          publishedAt: fi.publishedAt || fi.fetchedAt || null
        };
      })
    });
  } catch (error) {
    console.error('Error loading story detail:', error);
    return res.status(500).json({ success: false, message: 'Failed to load story details' });
  }
};

export const updateAdminStory = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid story ID' });
    }

    const updates = {};
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    if (Object.prototype.hasOwnProperty.call(body, 'category')) {
      const cat = typeof body.category === 'string' ? body.category.trim().toLowerCase() : '';
      if (!ALLOWED_CATEGORIES.includes(cat)) {
        return res.status(400).json({ success: false, message: 'Invalid category value' });
      }
      updates.category = cat;
      updates.topic = null;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'region')) {
      const reg = typeof body.region === 'string' ? body.region.trim().toLowerCase() : '';
      if (!ALLOWED_REGIONS.includes(reg)) {
        return res.status(400).json({ success: false, message: 'Invalid region value' });
      }
      updates.region = reg;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'title')) {
      const cleanTitle = typeof body.title === 'string' ? body.title.trim() : '';
      if (!cleanTitle || cleanTitle.length > 300) {
        return res.status(400).json({
          success: false,
          message: 'Title must be between 1 and 300 characters'
        });
      }
      updates.title = cleanTitle;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'hidden')) {
      if (typeof body.hidden !== 'boolean') {
        return res.status(400).json({ success: false, message: 'hidden must be a boolean' });
      }
      updates.hidden = body.hidden;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'pinned')) {
      if (typeof body.pinned !== 'boolean') {
        return res.status(400).json({ success: false, message: 'pinned must be a boolean' });
      }
      updates.pinned = body.pinned;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'imageUrl')) {
      if (body.imageUrl === null || body.imageUrl === '') {
        updates.imageUrl = null;
      } else if (typeof body.imageUrl === 'string' && isValidHttpUrl(body.imageUrl)) {
        updates.imageUrl = body.imageUrl.trim().slice(0, 1000);
      } else {
        return res.status(400).json({
          success: false,
          message: 'imageUrl must be a valid http:// or https:// URL'
        });
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, 'editorialNote')) {
      if (body.editorialNote === null || body.editorialNote === '') {
        updates.editorialNote = null;
      } else if (typeof body.editorialNote === 'string') {
        updates.editorialNote = body.editorialNote.trim().slice(0, 500);
      } else {
        return res.status(400).json({ success: false, message: 'editorialNote must be a string' });
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid fields provided to update' });
    }

    const story = await Story.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found' });
    }

    if (updates.title) {
      await Translation.deleteMany({ entityType: 'story', entityId: String(story._id) });
    }

    return res.json({
      success: true,
      story: serializeStoryRow(story)
    });
  } catch (error) {
    console.error('Error updating story:', error);
    return res.status(500).json({ success: false, message: 'Failed to update story' });
  }
};

export const updateStoryTranslation = async (req, res) => {
  try {
    const { id, lang } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid story ID' });
    }
    const targetLang = String(lang || '').trim().toLowerCase();
    if (!ALLOWED_LANGUAGES.includes(targetLang)) {
      return res.status(400).json({ success: false, message: 'Invalid target language' });
    }

    const story = await Story.findById(id).select('language').lean();
    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found' });
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 300) : '';
    const excerpt = typeof req.body?.excerpt === 'string' ? req.body.excerpt.trim().slice(0, 1000) : '';
    if (!title) {
      return res.status(400).json({ success: false, message: 'Translated title is required' });
    }

    const doc = await Translation.findOneAndUpdate(
      { entityType: 'story', entityId: String(id), targetLang },
      {
        $set: {
          sourceLang: story.language,
          title,
          excerpt,
          provider: 'manual',
          updatedAt: new Date()
        }
      },
      { upsert: true, new: true }
    ).lean();

    return res.json({
      success: true,
      translation: {
        targetLang: doc.targetLang,
        title: doc.title,
        excerpt: doc.excerpt,
        provider: doc.provider,
        updatedAt: doc.updatedAt
      }
    });
  } catch (error) {
    console.error('Error updating translation:', error);
    return res.status(500).json({ success: false, message: 'Failed to save translation' });
  }
};

export const retranslateAdminStory = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid story ID' });
    }
    const targetLang = String(req.body?.lang || '').trim().toLowerCase();
    if (!ALLOWED_LANGUAGES.includes(targetLang)) {
      return res.status(400).json({ success: false, message: 'Valid target language (en, fr, ar) required' });
    }

    const story = await Story.findById(id).select('title language').lean();
    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found' });
    }

    const items = await FeedItem.find({ storyId: story._id })
      .sort({ publishedAt: -1 })
      .select('snippet language')
      .lean();
    const excerpt = pickBestSnippetForItems(items, story.language, story.title);

    await Translation.deleteOne({
      entityType: 'story',
      entityId: String(id),
      targetLang
    });

    await batchTranslateAndSave(
      [
        {
          responseKey: String(id),
          entityType: 'story',
          entityId: String(id),
          sourceLang: story.language,
          title: story.title,
          excerpt
        }
      ],
      targetLang
    );

    const refreshed = await Translation.findOne({
      entityType: 'story',
      entityId: String(id),
      targetLang
    })
      .select('targetLang title excerpt provider updatedAt')
      .lean();

    if (!refreshed) {
      return res.status(502).json({
        success: false,
        message: 'Translation service did not return a refreshed translation'
      });
    }

    return res.json({
      success: true,
      translation: refreshed
    });
  } catch (error) {
    console.error('Error retranslating story:', error);
    return res.status(500).json({ success: false, message: 'Failed to re-translate story' });
  }
};

export const unlinkFeedItem = async (req, res) => {
  try {
    const { id, itemId } = req.params;
    if (!isValidObjectId(id) || !isValidObjectId(itemId)) {
      return res.status(400).json({ success: false, message: 'Invalid story or item ID' });
    }

    const item = await FeedItem.findOneAndUpdate(
      { _id: itemId, storyId: id },
      { $set: { storyId: null } },
      { new: true }
    );
    if (!item) {
      return res.status(404).json({ success: false, message: 'Linked feed item not found' });
    }

    const remaining = await FeedItem.find({ storyId: id })
      .select('sourceId language')
      .lean();
    const distinctSources = new Set(remaining.map((fi) => String(fi.sourceId))).size;
    const distinctLangs = [...new Set(remaining.map((fi) => fi.language).filter((l) => ALLOWED_LANGUAGES.includes(l)))];

    const updatedStory = await Story.findByIdAndUpdate(
      id,
      {
        $set: {
          itemCount: remaining.length,
          sourceCount: distinctSources,
          ...(distinctLangs.length ? { languages: distinctLangs } : {})
        }
      },
      { new: true }
    ).lean();

    return res.json({
      success: true,
      itemCount: updatedStory?.itemCount ?? remaining.length,
      sourceCount: updatedStory?.sourceCount ?? distinctSources
    });
  } catch (error) {
    console.error('Error unlinking feed item:', error);
    return res.status(500).json({ success: false, message: 'Failed to unlink source item' });
  }
};

export const bulkUpdateAdminStories = async (req, res) => {
  try {
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = [...new Set(rawIds.filter(isValidObjectId))].slice(0, 100);
    if (ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one valid story' });
    }

    const action = typeof req.body?.action === 'string' ? req.body.action.trim().toLowerCase() : '';
    const objectIds = ids.map((id) => new mongoose.Types.ObjectId(id));

    if (action === 'hide') {
      const r = await Story.updateMany({ _id: { $in: objectIds } }, { $set: { hidden: true, pinned: false } });
      return res.json({ success: true, modifiedCount: r.modifiedCount });
    }
    if (action === 'restore') {
      const r = await Story.updateMany({ _id: { $in: objectIds } }, { $set: { hidden: false } });
      return res.json({ success: true, modifiedCount: r.modifiedCount });
    }
    if (action === 'pin') {
      const r = await Story.updateMany({ _id: { $in: objectIds }, hidden: { $ne: true } }, { $set: { pinned: true } });
      return res.json({ success: true, modifiedCount: r.modifiedCount });
    }
    if (action === 'unpin') {
      const r = await Story.updateMany({ _id: { $in: objectIds } }, { $set: { pinned: false } });
      return res.json({ success: true, modifiedCount: r.modifiedCount });
    }
    if (action === 'category') {
      const cat = typeof req.body?.value === 'string' ? req.body.value.trim().toLowerCase() : '';
      if (!ALLOWED_CATEGORIES.includes(cat)) {
        return res.status(400).json({ success: false, message: 'Invalid desk category' });
      }
      const r = await Story.updateMany({ _id: { $in: objectIds } }, { $set: { category: cat, topic: null } });
      return res.json({ success: true, modifiedCount: r.modifiedCount });
    }
    if (action === 'region') {
      const reg = typeof req.body?.value === 'string' ? req.body.value.trim().toLowerCase() : '';
      if (!ALLOWED_REGIONS.includes(reg)) {
        return res.status(400).json({ success: false, message: 'Invalid region' });
      }
      const r = await Story.updateMany({ _id: { $in: objectIds } }, { $set: { region: reg } });
      return res.json({ success: true, modifiedCount: r.modifiedCount });
    }
    if (action === 'delete') {
      const [del] = await Promise.all([
        Story.deleteMany({ _id: { $in: objectIds } }),
        Translation.deleteMany({ entityType: 'story', entityId: { $in: ids } }),
        FeedItem.updateMany({ storyId: { $in: objectIds } }, { $set: { storyId: null } })
      ]);
      return res.json({ success: true, deletedCount: del.deletedCount });
    }

    return res.status(400).json({ success: false, message: 'Unsupported bulk action' });
  } catch (error) {
    console.error('Error in bulk story action:', error);
    return res.status(500).json({ success: false, message: 'Bulk action failed' });
  }
};

export const deleteAdminStory = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid story ID' });
    }

    const deleted = await Story.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Story not found' });
    }

    await Promise.all([
      Translation.deleteMany({ entityType: 'story', entityId: String(id) }),
      FeedItem.updateMany({ storyId: deleted._id }, { $set: { storyId: null } })
    ]);

    return res.json({
      success: true,
      message: 'Story deleted successfully',
      deletedId: String(id)
    });
  } catch (error) {
    console.error('Error deleting story:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete story' });
  }
};

export const getAdminSources = async (req, res) => {
  try {
    const [sources, itemCounts] = await Promise.all([
      Source.find({}).sort({ region: 1, active: -1, name: 1 }).lean(),
      FeedItem.aggregate([
        { $group: { _id: '$sourceId', count: { $sum: 1 }, latestPublishedAt: { $max: '$publishedAt' } } }
      ])
    ]);

    const statsBySource = new Map();
    for (const row of itemCounts) {
      statsBySource.set(String(row._id), {
        count: row.count || 0,
        latestPublishedAt: row.latestPublishedAt || null
      });
    }

    return res.json({
      success: true,
      sources: sources.map((src) => serializeSource(src, statsBySource.get(String(src._id))))
    });
  } catch (error) {
    console.error('Error fetching admin sources:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load sources'
    });
  }
};

const validateSourcePayload = (body = {}, requireAll = true) => {
  const updates = {};
  const setString = (key, maxLen = 200) => {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      const val = typeof body[key] === 'string' ? body[key].trim() : '';
      if (!val || val.length > maxLen) return `${key} is required (max ${maxLen} chars)`;
      updates[key] = val;
    } else if (requireAll) {
      return `${key} is required`;
    }
    return null;
  };

  let err = setString('name', 120);
  if (err) return { error: err };

  if (Object.prototype.hasOwnProperty.call(body, 'url') || requireAll) {
    if (!isValidHttpUrl(body.url)) return { error: 'Site URL must be a valid http:// or https:// URL' };
    updates.url = body.url.trim().slice(0, 500);
  }
  if (Object.prototype.hasOwnProperty.call(body, 'rssUrl') || requireAll) {
    if (!isValidHttpUrl(body.rssUrl)) return { error: 'RSS URL must be a valid http:// or https:// URL' };
    updates.rssUrl = body.rssUrl.trim().slice(0, 500);
  }
  if (Object.prototype.hasOwnProperty.call(body, 'language') || requireAll) {
    const lang = String(body.language || '').trim().toLowerCase();
    if (!ALLOWED_LANGUAGES.includes(lang)) return { error: 'Invalid language (en, fr, ar)' };
    updates.language = lang;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'region') || requireAll) {
    const reg = String(body.region || '').trim().toLowerCase();
    if (!ALLOWED_REGIONS.includes(reg)) return { error: 'Invalid region (tunisia, world)' };
    updates.region = reg;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'category') || requireAll) {
    const cat = String(body.category || '').trim().toLowerCase();
    if (!ALLOWED_CATEGORIES.includes(cat)) return { error: 'Invalid desk category' };
    updates.category = cat;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'sourceType') || requireAll) {
    const st = String(body.sourceType || '').trim().toLowerCase();
    if (!ALLOWED_SOURCE_TYPES.includes(st)) return { error: 'Invalid sourceType (official, agency, outlet)' };
    updates.sourceType = st;
  }
  for (const field of ['active', 'summaryAllowed', 'healthTrusted']) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      if (typeof body[field] !== 'boolean') return { error: `${field} must be a boolean` };
      updates[field] = body[field];
    }
  }
  return { updates };
};

export const createAdminSource = async (req, res) => {
  try {
    const { updates, error } = validateSourcePayload(req.body || {}, true);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }
    const created = await new Source(updates).save();
    return res.status(201).json({
      success: true,
      source: serializeSource(created.toObject())
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(400).json({ success: false, message: 'A source with this RSS URL already exists' });
    }
    console.error('Error creating source:', error);
    return res.status(500).json({ success: false, message: 'Failed to create source' });
  }
};

export const updateAdminSource = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid source ID' });
    }

    const { updates, error } = validateSourcePayload(req.body || {}, false);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid fields provided to update' });
    }

    const source = await Source.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!source) {
      return res.status(404).json({ success: false, message: 'Source not found' });
    }

    return res.json({
      success: true,
      source: serializeSource(source)
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(400).json({ success: false, message: 'Another source already uses this RSS URL' });
    }
    console.error('Error updating source:', error);
    return res.status(500).json({ success: false, message: 'Failed to update source' });
  }
};

export const deleteAdminSource = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid source ID' });
    }
    const deleted = await Source.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Source not found' });
    }
    return res.json({ success: true, deletedId: String(id) });
  } catch (error) {
    console.error('Error deleting source:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete source' });
  }
};

export const triggerTranslationWarm = async (req, res) => {
  try {
    const now = Date.now();
    if (now - lastManualWarmAt < MANUAL_WARM_COOLDOWN_MS) {
      const waitSec = Math.ceil((MANUAL_WARM_COOLDOWN_MS - (now - lastManualWarmAt)) / 1000);
      return res.status(429).json({
        success: false,
        message: `Translation warm-up ran recently. Please wait ${waitSec}s before triggering again.`
      });
    }

    lastManualWarmAt = now;
    setImmediate(() => {
      warmRecentTranslations({ limit: 300, waveSize: 15 }).catch(() => {});
    });

    return res.status(202).json({
      success: true,
      message: 'Translation warm-up started for the latest 300 stories.'
    });
  } catch (error) {
    console.error('Error triggering translation warm:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to start translation warm-up'
    });
  }
};
