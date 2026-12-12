import mongoose from 'mongoose';
import Parser from 'rss-parser';
import dotenv from 'dotenv';
import FetchLog from '../models/FetchLog.js';
import Source from '../models/Source.js';
import { processFeedItems } from '../utils/processFeedItems.js';

dotenv.config();

const FEED_TIMEOUT_MS = 15_000;
const ERROR_MAX_LENGTH = 300;
const dryRun = process.argv.includes('--dry-run');
const parser = new Parser();

const getErrorMessage = (error) =>
  (error instanceof Error ? error.message : 'Unknown error').slice(
    0,
    ERROR_MAX_LENGTH
  );

const createUserAgent = () => {
  const contactEmail = process.env.CONTACT_EMAIL?.trim().replace(/[\r\n]/g, '');
  return contactEmail
    ? `NeopressBot/1.0 (+mailto:${contactEmail})`
    : 'NeopressBot/1.0 (RSS news feed ingestion)';
};

const fetchAndParseFeed = async (source) => {
  const response = await fetch(source.rssUrl, {
    headers: {
      'User-Agent': createUserAgent(),
      Accept:
        'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1'
    },
    signal: AbortSignal.timeout(FEED_TIMEOUT_MS)
  });

  if (!response.ok) {
    throw new Error(`Feed request returned HTTP ${response.status}`);
  }

  return parser.parseString(await response.text());
};

const recordSourceResult = async (source, result) => {
  const fetchedAt = new Date();
  const update =
    result.status === 'ok'
      ? {
          $set: {
            lastFetchedAt: fetchedAt,
            lastStatus: 'ok',
            lastError: null,
            consecutiveFailures: 0
          }
        }
      : {
          $set: {
            lastFetchedAt: fetchedAt,
            lastStatus: 'error',
            lastError: result.error
          },
          $inc: { consecutiveFailures: 1 }
        };

  const updatedSource = await Source.findByIdAndUpdate(source._id, update, {
    new: true,
    runValidators: true
  }).select('consecutiveFailures');

  if (!updatedSource) {
    throw new Error(`Source ${source.name} no longer exists`);
  }

  await FetchLog.create({
    sourceId: source._id,
    startedAt: result.startedAt,
    durationMs: result.durationMs,
    status: result.status,
    itemsSeen: result.itemsSeen,
    itemsNew: result.itemsNew,
    error: result.error
  });

  return updatedSource.consecutiveFailures;
};

const fetchOneSource = async (source) => {
  const startedAt = new Date();
  let status = 'error';
  let itemsSeen = 0;
  let itemsNew = 0;
  let itemsSkipped = 0;
  let invalidLinks = 0;
  let errorMessage = null;
  let consecutiveFailures = source.consecutiveFailures || 0;
  const result = {
    startedAt,
    durationMs: 0,
    status,
    itemsSeen,
    itemsNew,
    error: null
  };

  try {
    const feed = await fetchAndParseFeed(source);
    const items = Array.isArray(feed.items) ? feed.items : [];
    const processed = await processFeedItems(items, source, { dryRun });

    itemsSeen = processed.itemsSeen;
    itemsNew = processed.itemsNew;
    itemsSkipped = processed.itemsSkipped;
    invalidLinks = processed.invalidLinks;
    status = 'ok';

    if (dryRun) {
      for (const item of processed.itemsToInsert) {
        console.log(
          `DRY RUN insert: ${source.name} | ${item.canonicalUrl} | ${item.title}`
        );
      }
    }
  } catch (error) {
    errorMessage = getErrorMessage(error);
    console.error(`Feed failed for ${source.name}: ${errorMessage}`);
  }

  result.durationMs = Date.now() - startedAt.getTime();
  result.status = status;
  result.itemsSeen = itemsSeen;
  result.itemsNew = itemsNew;
  result.error = errorMessage;

  if (dryRun) {
    if (status === 'error') consecutiveFailures += 1;
  } else {
    try {
      consecutiveFailures = await recordSourceResult(source, result);
    } catch (error) {
      console.error(
        `Could not record fetch result for ${source.name}: ${getErrorMessage(error)}`
      );
      status = 'error';
      result.status = status;
      result.error = result.error || getErrorMessage(error);
      consecutiveFailures += 1;
    }
  }

  if (itemsSkipped > 0 || invalidLinks > 0) {
    console.warn(
      `${source.name}: skipped ${itemsSkipped} item(s), including ${invalidLinks} invalid link(s).`
    );
  }

  console.log(
    `${source.name} | seen: ${itemsSeen} | new: ${itemsNew} | status: ${status}`
  );

  return { ...result, status, consecutiveFailures };
};

const run = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable is required');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const sources = await Source.find({
      active: true,
      rssUrl: { $ne: 'TODO' }
    }).sort({ _id: 1 });

    if (sources.length === 0) {
      console.error('No active RSS sources are configured.');
      process.exitCode = 1;
      return;
    }

    const results = [];
    for (const source of sources) {
      results.push(await fetchOneSource(source));
    }

    const totalSeen = results.reduce((total, result) => total + result.itemsSeen, 0);
    const totalNew = results.reduce((total, result) => total + result.itemsNew, 0);
    const failedSources = results.filter((result) => result.status === 'error').length;
    console.log(
      `Feed fetch total | sources: ${sources.length} | failed: ${failedSources} | seen: ${totalSeen} | new: ${totalNew}${dryRun ? ' | dry run' : ''}`
    );

    if (
      failedSources === sources.length ||
      results.some((result) => result.consecutiveFailures >= 3)
    ) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
};

try {
  await run();
} catch (error) {
  console.error(
    'Feed fetch runner failed:',
    error instanceof Error ? error.message : 'Unknown error'
  );
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
