import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import FeedItem from '../models/FeedItem.js';
import Story from '../models/Story.js';
import { fetchOgImageForUrl, safeExternalUrl } from '../utils/articleImage.js';

const serverDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
const envPath = path.join(serverDirectory, '.env');
const fileEnv = fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {};
const env = { ...fileEnv, ...process.env };

const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;
const DEFAULT_LIMIT = 40;
const DEFAULT_CONCURRENCY = 4;

const parseOptions = (args) => {
  const options = {
    dryRun: false,
    limit: Number(env.IMAGE_ENRICH_MAX_PER_RUN || DEFAULT_LIMIT),
    concurrency: DEFAULT_CONCURRENCY,
    windowDays: 5
  };

  for (let i = 0; i < args.length; i += 1) {
    const [flag, inlineValue] = args[i].split(/=(.*)/s, 2);
    if (flag === '--dry-run') {
      options.dryRun = true;
    } else if (flag === '--limit' || flag === '--concurrency' || flag === '--window-days') {
      const raw = inlineValue ?? args[++i];
      const num = Number(raw);
      if (!Number.isInteger(num) || num < 1) {
        throw new Error(`${flag} must be a positive integer`);
      }
      if (flag === '--limit') options.limit = num;
      else if (flag === '--concurrency') options.concurrency = Math.min(num, 8);
      else options.windowDays = num;
    } else {
      throw new Error(`Unknown option: ${flag}`);
    }
  }

  if (!Number.isInteger(options.limit) || options.limit < 1) {
    options.limit = DEFAULT_LIMIT;
  }
  return options;
};

const enrichStoryImage = async (story, items, { dryRun }) => {
  const candidateUrls = [];
  const seen = new Set();
  for (const item of items) {
    const safe = safeExternalUrl(item.url);
    if (safe && !seen.has(safe)) {
      seen.add(safe);
      candidateUrls.push(safe);
    }
    if (candidateUrls.length >= 2) break;
  }

  if (candidateUrls.length === 0) {
    return 'skipped';
  }

  for (const url of candidateUrls) {
    const imageUrl = await fetchOgImageForUrl(url);
    if (!imageUrl) continue;

    if (!dryRun) {
      await Story.updateOne(
        {
          _id: story._id,
          $or: [{ imageUrl: null }, { imageUrl: '' }, { imageUrl: { $exists: false } }]
        },
        { $set: { imageUrl } }
      );
    }
    return 'updated';
  }

  return 'missing';
};

const runWithConcurrency = async (items, limit, worker) => {
  let index = 0;
  const results = [];
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await worker(items[current]);
    }
  });
  await Promise.all(runners);
  return results;
};

const main = async () => {
  const options = parseOptions(process.argv.slice(2));
  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing (set in environment or server/.env)');
  }

  await mongoose.connect(env.MONGODB_URI, {
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 10000
  });

  try {
    const cutoff = new Date(Date.now() - options.windowDays * (FIVE_DAYS_MS / 5));
    const stories = await Story.find({
      hidden: { $ne: true },
      lastUpdatedAt: { $gte: cutoff },
      $or: [{ imageUrl: null }, { imageUrl: '' }, { imageUrl: { $exists: false } }]
    })
      .sort({ lastUpdatedAt: -1 })
      .limit(options.limit)
      .select('_id lastUpdatedAt')
      .lean();

    if (stories.length === 0) {
      console.log('Image enrichment: scanned=0, updated=0, missing=0, skipped=0, failed=0');
      return;
    }

    const storyIds = stories.map((story) => story._id);
    const items = await FeedItem.find({ storyId: { $in: storyIds } })
      .sort({ publishedAt: -1, fetchedAt: -1 })
      .select('storyId url publishedAt fetchedAt')
      .lean();

    const itemsByStory = new Map();
    for (const item of items) {
      const key = String(item.storyId);
      if (!itemsByStory.has(key)) itemsByStory.set(key, []);
      itemsByStory.get(key).push(item);
    }

    const counts = { scanned: stories.length, updated: 0, missing: 0, skipped: 0, failed: 0 };
    await runWithConcurrency(stories, options.concurrency, async (story) => {
      try {
        const outcome = await enrichStoryImage(
          story,
          itemsByStory.get(String(story._id)) || [],
          options
        );
        counts[outcome] += 1;
      } catch {
        counts.failed += 1;
      }
    });

    console.log(
      `Image enrichment${options.dryRun ? ' (dry-run)' : ''}: ` +
        `scanned=${counts.scanned}, updated=${counts.updated}, ` +
        `missing=${counts.missing}, skipped=${counts.skipped}, failed=${counts.failed}`
    );
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((err) => {
  console.error('Image enrichment failed:', err.message);
  process.exit(1);
});
