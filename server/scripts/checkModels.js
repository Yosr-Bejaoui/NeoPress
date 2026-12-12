import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Source from '../models/Source.js';
import FeedItem from '../models/FeedItem.js';
import Story from '../models/Story.js';
import Summary from '../models/Summary.js';

dotenv.config();

const checkModels = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable is required');
  }

  await mongoose.connect(process.env.MONGODB_URI);

  let sourceId;
  let storyId;

  try {
    await Promise.all([
      Source.init(),
      FeedItem.init(),
      Story.init(),
      Summary.init()
    ]);

    const runId = new mongoose.Types.ObjectId().toString();
    const source = await Source.create({
      name: `Model check ${runId}`,
      url: 'https://example.invalid',
      rssUrl: `https://example.invalid/rss/${runId}`,
      language: 'en',
      region: 'world',
      category: 'news',
      sourceType: 'outlet',
      active: false
    });
    sourceId = source._id;

    const story = await Story.create({
      title: `Model check ${runId}`,
      region: 'world',
      category: 'news',
      language: 'en'
    });
    storyId = story._id;

    const item = await FeedItem.create({
      sourceId,
      url: `https://Example.com/news/${runId}/?utm_source=test#top`,
      title: `Model check ${runId}`,
      snippet: 'Fake feed item used only to verify model persistence.',
      language: 'en',
      region: 'world',
      category: 'news'
    });
    assert.equal(
      item.canonicalUrl,
      `https://example.com/news/${runId}`
    );

    await Summary.create({
      storyId,
      language: 'en',
      text: 'Fake summary used only to verify model persistence.',
      status: 'ok',
      model: 'model-check'
    });

    await assert.rejects(
      FeedItem.create({
        sourceId,
        url: `https://example.com/news/${runId}?utm_medium=check#duplicate`,
        title: `Duplicate model check ${runId}`,
        language: 'en',
        region: 'world',
        category: 'news'
      }),
      (error) => error?.code === 11000
    );

    console.log(
      'Model checks passed: Source, FeedItem, Story, Summary, and canonicalUrl uniqueness.'
    );
  } finally {
    const cleanup = [];
    if (sourceId) {
      cleanup.push(FeedItem.deleteMany({ sourceId }));
      cleanup.push(Source.deleteOne({ _id: sourceId }));
    }
    if (storyId) {
      cleanup.push(Summary.deleteMany({ storyId }));
      cleanup.push(Story.deleteOne({ _id: storyId }));
    }
    await Promise.all(cleanup);
  }
};

try {
  await checkModels();
} catch (error) {
  console.error(
    'Model checks failed:',
    error instanceof Error ? error.message : 'Unknown error'
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
