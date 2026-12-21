import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Source from '../models/Source.js';

dotenv.config();

const sourcesPath = fileURLToPath(
  new URL('../config/sources.json', import.meta.url)
);

const seedSources = async () => {
  const args = process.argv.slice(2);
  const syncFlags = args.includes('--sync-flags');
  const unknownArgs = args.filter((arg) => arg !== '--sync-flags');
  if (unknownArgs.length > 0) {
    throw new Error(`Unknown option: ${unknownArgs.join(', ')}`);
  }

  const sources = JSON.parse(await readFile(sourcesPath, 'utf8'));
  if (!Array.isArray(sources)) {
    throw new TypeError('sources.json must contain an array');
  }

  let inserted = 0;
  let updated = 0;
  const pendingSources = sources.filter((source) => source.rssUrl !== 'TODO');
  const skipped = sources.length - pendingSources.length;

  if (pendingSources.length === 0) {
    console.log(
      `Source seed complete: ${inserted} inserted, ${updated} updated, ${skipped} skipped (TODO RSS URLs).`
    );
    return;
  }

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable is required');
  }

  await mongoose.connect(process.env.MONGODB_URI);

  if (syncFlags) {
    for (const source of pendingSources) {
      const result = await Source.updateOne(
        { rssUrl: source.rssUrl },
        {
          $set: {
            active: Boolean(source.active),
            summaryAllowed: Boolean(source.summaryAllowed)
          }
        },
        { runValidators: true }
      );
      if (result.matchedCount > 0) updated += 1;
    }

    const docs = await Source.find({})
      .select('name active summaryAllowed')
      .sort({ name: 1 })
      .lean();
    console.log(
      `Source flag sync complete: ${updated} updated, ${skipped} skipped (TODO RSS URLs).`
    );
    for (const doc of docs) {
      console.log(
        `- ${doc.name}: active=${doc.active}, summaryAllowed=${doc.summaryAllowed}`
      );
    }
    return;
  }

  for (const source of pendingSources) {
    const sourceFields = { ...source };
    delete sourceFields.summaryAllowed;
    delete sourceFields.healthTrusted;
    const result = await Source.updateOne(
      { rssUrl: source.rssUrl },
      {
        $set: sourceFields,
        $setOnInsert: {
          summaryAllowed: source.summaryAllowed ?? false,
          healthTrusted: source.healthTrusted ?? false
        }
      },
      { upsert: true, runValidators: true }
    );

    if (result.upsertedCount > 0) {
      inserted += 1;
    } else if (result.matchedCount > 0) {
      updated += 1;
    }
  }

  console.log(
    `Source seed complete: ${inserted} inserted, ${updated} updated, ${skipped} skipped (TODO RSS URLs).`
  );
};

try {
  await seedSources();
} catch (error) {
  console.error(
    'Source seed failed:',
    error instanceof Error ? error.message : 'Unknown error'
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
