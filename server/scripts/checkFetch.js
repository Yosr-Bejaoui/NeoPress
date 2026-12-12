import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import FeedItem from '../models/FeedItem.js';
import Source from '../models/Source.js';
import { processFeedItems } from '../utils/processFeedItems.js';
import Parser from 'rss-parser';

dotenv.config();

const parser = new Parser();

const checkFetch = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable is required');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  let sourceId;

  try {
    await Promise.all([Source.init(), FeedItem.init()]);

    const runId = new mongoose.Types.ObjectId().toString();
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel>
        <title>Fetch check fixture</title><link>https://example.test/</link>
        <description>Local test fixture</description>
        <item>
          <title>Fixture story</title>
          <link>https://Example.com/check-fetch/${runId}/?utm_source=fixture#top</link>
          <description><![CDATA[<p>A <strong>fixture</strong> story &amp; snippet. ${'x'.repeat(600)}</p>]]></description>
          <pubDate>${new Date().toUTCString()}</pubDate>
        </item>
        <item>
          <title>Duplicate fixture story</title>
          <link>https://example.com/check-fetch/${runId}?utm_medium=fixture#duplicate</link>
          <description>Duplicate canonical URL.</description>
          <pubDate>${new Date().toUTCString()}</pubDate>
        </item>
      </channel></rss>`;
    const feed = await parser.parseString(rss);

    const source = await Source.create({
      name: `Fetch check ${runId}`,
      url: 'https://example.test/',
      rssUrl: `https://example.test/rss/${runId}`,
      language: 'en',
      region: 'world',
      category: 'news',
      sourceType: 'outlet',
      active: false
    });
    sourceId = source._id;

    const firstRun = await processFeedItems(feed.items, source);
    assert.equal(firstRun.itemsSeen, 2);
    assert.equal(firstRun.itemsNew, 1);

    const inserted = await FeedItem.findOne({ sourceId }).lean();
    assert.ok(inserted);
    assert.equal(
      inserted.canonicalUrl,
      `https://example.com/check-fetch/${runId}`
    );
    assert.ok(inserted.snippet.startsWith('A fixture story & snippet.'));
    assert.equal(inserted.snippet.length, 500);

    const secondRun = await processFeedItems(feed.items, source);
    assert.equal(secondRun.itemsNew, 0);

    console.log(
      'Fetch checks passed: fixture parsing, canonical URL, snippet stripping, and deduplication.'
    );
  } finally {
    if (sourceId) {
      await Promise.all([
        FeedItem.deleteMany({ sourceId }),
        Source.deleteOne({ _id: sourceId })
      ]);
    }
  }
};

try {
  await checkFetch();
} catch (error) {
  console.error(
    'Fetch checks failed:',
    error instanceof Error ? error.message : 'Unknown error'
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
