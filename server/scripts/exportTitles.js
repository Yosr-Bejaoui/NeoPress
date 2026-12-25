import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import FeedItem from '../models/FeedItem.js';
import Source from '../models/Source.js';

const serverDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
const envPath = path.join(serverDirectory, '.env');
const fileEnv = fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {};
const env = { ...fileEnv, ...process.env };

if (!env.MONGODB_URI) {
  throw new Error('MONGODB_URI is missing (set in environment or server/.env)');
}

const outputDirectory = path.join(serverDirectory, 'tmp');
const outputPath = path.join(outputDirectory, 'titles-sample.txt');

const run = async () => {
  await mongoose.connect(env.MONGODB_URI);
  try {
    const rows = await FeedItem.aggregate([
      { $match: { region: 'tunisia', publishedAt: { $type: 'date' } } },
      { $sort: { publishedAt: -1, _id: 1 } },
      { $limit: 200 },
      {
        $lookup: {
          from: Source.collection.collectionName,
          localField: 'sourceId',
          foreignField: '_id',
          as: 'source'
        }
      },
      { $unwind: { path: '$source', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          sourceName: { $ifNull: ['$source.name', 'Unknown source'] },
          language: { $ifNull: ['$language', 'unknown'] },
          category: { $ifNull: ['$category', 'unknown'] },
          publishedAt: 1,
          title: {
            $convert: { input: '$title', to: 'string', onError: '', onNull: '' }
          }
        }
      }
    ]);

    fs.mkdirSync(outputDirectory, { recursive: true });
    const contents = rows
      .map(({ sourceName, language, category, publishedAt, title }) => {
        const safeTitle = String(title).replace(/[\r\n]+/g, ' ').trim();
        return `[${sourceName} | ${language} | ${category} | ${new Date(publishedAt).toISOString()}] ${safeTitle}`;
      })
      .join('\n');
    fs.writeFileSync(outputPath, contents ? `${contents}\n` : '', 'utf8');
    console.log(`Exported ${rows.length} titles to server/tmp/titles-sample.txt.`);
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  console.error(
    `Title export failed (${error.name || 'Error'}). Check server/.env and database access.`
  );
  process.exitCode = 1;
});
