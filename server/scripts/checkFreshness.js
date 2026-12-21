import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Alert from '../models/Alert.js';
import FeedItem from '../models/FeedItem.js';
import Story from '../models/Story.js';
import { escapeTelegramHtml, sendRateLimitedAlert } from '../utils/telegram.js';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(serverDir, '.env') });

const FEED_MAX_AGE_MS = 3 * 60 * 60 * 1000;
const STORY_MAX_AGE_MS = 6 * 60 * 60 * 1000;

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
      problems.push(`newest FeedItem age: ${hours}h (limit 3h)`);
    }
    if (storyAgeMs > STORY_MAX_AGE_MS) {
      const hours = Number.isFinite(storyAgeMs)
        ? (storyAgeMs / 3600000).toFixed(1)
        : 'none';
      problems.push(`newest Story age: ${hours}h (limit 6h)`);
    }

    if (problems.length === 0) {
      console.log(
        `Freshness OK: feedItemAge=${(itemAgeMs / 3600000).toFixed(1)}h, storyAge=${(storyAgeMs / 3600000).toFixed(1)}h.`
      );
      return;
    }

    const message = `⚠️ <b>Freshness check failed</b>\n${problems
      .map((p) => `• ${escapeTelegramHtml(p)}`)
      .join('\n')}`;
    console.error(`Freshness FAILED: ${problems.join('; ')}`);

    await sendRateLimitedAlert({
      AlertModel: Alert,
      workflow: 'freshness-check',
      text: message,
      botToken: process.env.TELEGRAM_BOT_TOKEN,
      chatId: process.env.TELEGRAM_ALERT_CHAT_ID,
      now
    });
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  console.error(`Freshness check error: ${error?.message || 'Unknown error'}`);
  process.exitCode = 1;
});
