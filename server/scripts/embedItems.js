import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import FeedItem from '../models/FeedItem.js';
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  createEmbeddingClient,
  embedTexts,
  prepareClusteringText
} from '../utils/geminiEmbeddings.js';

const serverDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
const envPath = path.join(serverDirectory, '.env');
const fileEnv = fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {};
const env = { ...fileEnv, ...process.env };
const configuredMaximum =
  process.env.EMBED_MAX_PER_RUN ?? env.EMBED_MAX_PER_RUN ?? '500';
const maximumPerRun = Number(configuredMaximum);
const configuredDelay =
  process.env.EMBED_DELAY_MS ?? env.EMBED_DELAY_MS ?? '1500';
const delayBetweenBatches = Number(configuredDelay);
const MAX_BATCH_ITEMS = 16;
const MAX_BATCH_CHARS = 4_000;
const stats = {
  candidates: 0,
  selected: 0,
  embedded: 0,
  skippedSameModel: 0,
  failed: 0,
  notAttempted: 0,
  apiCalls: 0,
  retries: 0,
  remaining: null,
  remainingWithin7Days: null
};
let retryAfterMs = null;

if (!env.MONGODB_URI) {
  throw new Error('MONGODB_URI is missing from server/.env');
}
if (!env.GEMINI_API_KEY) {
  throw new Error('GEMINI_API_KEY is missing from server/.env');
}
if (!Number.isInteger(maximumPerRun) || maximumPerRun < 0) {
  throw new Error('EMBED_MAX_PER_RUN must be a non-negative integer');
}
if (!Number.isInteger(delayBetweenBatches) || delayBetweenBatches < 0) {
  throw new Error('EMBED_DELAY_MS must be a non-negative integer');
}

const pendingFilter = {
  $or: [
    { embeddingModel: { $ne: EMBEDDING_MODEL } },
    { embedding: { $exists: false } },
    { embedding: null },
    { embedding: { $size: 0 } }
  ]
};

const textFor = (item) =>
  Array.from(`${item.title || ''}. ${item.snippet || ''}`)
    .slice(0, 400)
    .join('');

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const makeBatches = (items) => {
  const batches = [];
  let batch = [];
  let batchCharacters = 0;

  for (const item of items) {
    const text = textFor(item);
    const characters = Array.from(prepareClusteringText(text)).length;
    if (
      batch.length > 0 &&
      (batch.length >= MAX_BATCH_ITEMS ||
        batchCharacters + characters > MAX_BATCH_CHARS)
    ) {
      batches.push(batch);
      batch = [];
      batchCharacters = 0;
    }
    batch.push({ item, text });
    batchCharacters += characters;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
};

const run = async () => {
  let connected = false;
  try {
    await mongoose.connect(env.MONGODB_URI, { autoIndex: false });
    connected = true;
    const [totalItems, candidateCount] = await Promise.all([
      FeedItem.countDocuments(),
      FeedItem.countDocuments(pendingFilter)
    ]);
    stats.candidates = candidateCount;
    stats.skippedSameModel = Math.max(0, totalItems - candidateCount);
    if (maximumPerRun === 0 || candidateCount === 0) return;

    const items = await FeedItem.find(pendingFilter)
      .select('title snippet embeddingModel')
      .sort({ publishedAt: -1, _id: 1 })
      .limit(maximumPerRun)
      .lean();
    stats.selected = items.length;
    const client = createEmbeddingClient(env.GEMINI_API_KEY, {
      onRetryAfter: (milliseconds) => {
        retryAfterMs = milliseconds;
      }
    });
    const batches = makeBatches(items);

    for (const [index, batch] of batches.entries()) {
      let vectors;
      retryAfterMs = null;
      try {
        vectors = await embedTexts(
          client,
          batch.map((entry) => entry.text),
          {
            onRequest: () => { stats.apiCalls += 1; },
            onRetry: () => { stats.retries += 1; },
            getRetryAfterMs: () => retryAfterMs
          }
        );
      } catch (error) {
        stats.failed += batch.length;
        throw error;
      }

      const embeddedAt = new Date();
      let result;
      try {
        result = await FeedItem.bulkWrite(
          batch.map(({ item }, index) => ({
            updateOne: {
              filter: {
                _id: item._id,
                $or: [
                  { embeddingModel: { $ne: EMBEDDING_MODEL } },
                  { embedding: { $exists: false } },
                  { embedding: null },
                  { embedding: { $size: 0 } }
                ]
              },
              update: {
                $set: {
                  embedding: vectors[index],
                  embeddingModel: EMBEDDING_MODEL,
                  embeddedAt
                }
              }
            }
          })),
          { ordered: true }
        );
      } catch {
        stats.failed += batch.length;
        throw new Error('Embedding persistence failed');
      }
      stats.embedded += result.modifiedCount;
      stats.skippedSameModel += batch.length - result.modifiedCount;
      if (index < batches.length - 1 && delayBetweenBatches > 0) {
        await wait(delayBetweenBatches);
      }
    }
  } catch (error) {
    stats.notAttempted = Math.max(
      0,
      stats.selected - stats.embedded - stats.failed
    );
    const status = Number(error.status) || null;
    console.error(
      `Embedding run failed (${error.name || 'Error'}${status ? `, HTTP ${status}` : ''}).`
    );
    process.exitCode = 1;
  } finally {
    if (connected) {
      try {
        const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const recentOrUnknown = {
          $and: [
            pendingFilter,
            {
              $or: [
                { publishedAt: { $gte: cutoff } },
                { publishedAt: null },
                { publishedAt: { $exists: false } }
              ]
            }
          ]
        };
        [stats.remaining, stats.remainingWithin7Days] = await Promise.all([
          FeedItem.countDocuments(pendingFilter),
          FeedItem.countDocuments(recentOrUnknown)
        ]);
      } catch {
        console.error('Could not count remaining FeedItems.');
        process.exitCode = 1;
      }

      try {
        await mongoose.disconnect();
      } catch {
        console.error('Could not close the database connection cleanly.');
        process.exitCode = 1;
      }
    }

    const remainingOlderThan7Days =
      stats.remaining === null || stats.remainingWithin7Days === null
        ? 'unknown'
        : stats.remaining - stats.remainingWithin7Days;
    console.log(
      `Embedding counts: candidates=${stats.candidates}, selected=${stats.selected}, embedded=${stats.embedded}, skippedSameModel=${stats.skippedSameModel}, failed=${stats.failed}, notAttempted=${stats.notAttempted}, apiCalls=${stats.apiCalls}, retries=${stats.retries}, remaining=${stats.remaining ?? 'unknown'}, remainingWithin7Days=${stats.remainingWithin7Days ?? 'unknown'}, remainingOlderThan7Days=${remainingOlderThan7Days}.`
    );
  }
};

run().catch(() => {
  console.error('Embedding run could not start.');
  process.exitCode = 1;
});
