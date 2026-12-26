import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import FeedItem from '../models/FeedItem.js';
import Story from '../models/Story.js';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(serverDir, '.env') });

const FEED_MAX_HOURS = Number(process.env.FRESHNESS_FEED_MAX_HOURS) || 6;
const STORY_MAX_HOURS = Number(process.env.FRESHNESS_STORY_MAX_HOURS) || 12;
const FEED_MAX_AGE_MS = FEED_MAX_HOURS * 60 * 60 * 1000;
const STORY_MAX_AGE_MS = STORY_MAX_HOURS * 60 * 60 * 1000;

const run = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required');
  }
  const now = new Date();
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  try {
    const [newestItem, newestStory] = await Promise.all([
      FeedItem.findOne({}).sort({ fetchedAt: -1 }).select('fetchedAt').lean(),
      Story.findOne({}).sort({ lastUpdatedAt: -1 }).select('lastUpdatedAt').lean()
    ]);

    const problems = [];
    const itemAgeMs = newestItem?.fetchedAt
      ? now.getTime() - new Date(newestItem.fetchedAt).getTime()
      : Number.POSITIVE_INFINITY;
    const storyAgeMs = newestStory?.lastUpdatedAt
      ? now.getTime() - new Date(newestStory.lastUpdatedAt).getTime()
      : Number.POSITIVE_INFINITY;

    if (itemAgeMs > FEED_MAX_AGE_MS) {
      const hours = Number.isFinite(itemAgeMs)
        ? (itemAgeMs / 3600000).toFixed(1)
        : 'none';
      problems.push(`newest FeedItem age: ${hours}h (limit ${FEED_MAX_HOURS}h)`);
    }
    if (storyAgeMs > STORY_MAX_AGE_MS) {
      const hours = Number.isFinite(storyAgeMs)
        ? (storyAgeMs / 3600000).toFixed(1)
        : 'none';
      problems.push(`newest Story age: ${hours}h (limit ${STORY_MAX_HOURS}h)`);
    }

    if (problems.length === 0) {
      console.log(
        `Freshness OK: feedItemAge=${(itemAgeMs / 3600000).toFixed(1)}h, storyAge=${(storyAgeMs / 3600000).toFixed(1)}h.`
      );
      return;
    }

    console.error(`Freshness FAILED: ${problems.join('; ')}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  console.error(`Freshness check error: ${error?.message || 'Unknown error'}`);
  process.exitCode = 1;
});
