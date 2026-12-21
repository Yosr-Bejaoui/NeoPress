import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Digest from '../models/Digest.js';
import Story from '../models/Story.js';
import Summary from '../models/Summary.js';
import {
  escapeTelegramHtml,
  sendTelegramMessage,
  splitTelegramMessages
} from '../utils/telegram.js';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(serverDir, '.env') });

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const MIN_STORIES = 3;
const MAX_STORIES = 8;

const LABELS = {
  ar: {
    header: (dateKey) => `📰 <b>ملخص أخبار تونس — ${escapeTelegramHtml(dateKey)}</b>`,
    footer: (siteLink) =>
      `المزيد من الأخبار والمصادر الأصلية على <a href="${escapeTelegramHtml(siteLink)}">NeoPress</a>`,
    sources: (n) => (n === 1 ? 'مصدر واحد' : n === 2 ? 'مصدران' : `${n} مصادر`)
  },
  fr: {
    header: (dateKey) => `📰 <b>Récap Tunisie — ${escapeTelegramHtml(dateKey)}</b>`,
    footer: (siteLink) =>
      `Plus d’actualités et de sources originales sur <a href="${escapeTelegramHtml(siteLink)}">NeoPress</a>`,
    sources: (n) => (n === 1 ? '1 source' : `${n} sources`)
  }
};

const publicStoryId = (rawId) =>
  `s-${createHash('sha256').update(String(rawId)).digest('hex').slice(0, 12)}`;

const parseArgs = (args) => {
  const options = { dryRun: false, language: 'ar', force: false };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--language') {
      const value = args[++i];
      if (!['ar', 'fr'].includes(value)) {
        throw new Error('--language must be "ar" or "fr"');
      }
      options.language = value;
    } else if (arg.startsWith('--language=')) {
      const value = arg.split('=', 2)[1];
      if (!['ar', 'fr'].includes(value)) {
        throw new Error('--language must be "ar" or "fr"');
      }
      options.language = value;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return options;
};

const tunisDateKey = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Tunis',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
};

const normalizeSiteBase = () => {
  const origin = String(process.env.SITE_URL || 'https://neopress.example')
    .trim()
    .replace(/\/+$/, '');
  const rawBase = String(process.env.SITE_BASE_PATH || '').trim().replace(/^\/+|\/+$/g, '');
  const basePath = rawBase ? `/${rawBase}/` : '/';
  return `${origin}${basePath}`;
};

const buildDigestMessages = (stories, summaryByStory, language, dateKey, siteBase) => {
  const t = LABELS[language];
  const langHome = `${siteBase}${language}/`;
  const blocks = [t.header(dateKey)];

  for (const story of stories) {
    const pubId = publicStoryId(story._id);
    const storyUrl = `${siteBase}${language}/story/${pubId}/`;
    const count = Number(story.sourceCount || 0);
    let line = `• <a href="${escapeTelegramHtml(storyUrl)}">${escapeTelegramHtml(story.title)}</a> — ${escapeTelegramHtml(t.sources(count))}`;
    const summary = summaryByStory.get(String(story._id));
    if (
      summary &&
      summary.status === 'ok' &&
      summary.verified === true &&
      typeof summary.text === 'string' &&
      summary.text.trim().length > 0
    ) {
      line += `\n  ${escapeTelegramHtml(summary.text.trim())}`;
    }
    blocks.push(line);
  }

  blocks.push(t.footer(langHome));
  return splitTelegramMessages(blocks);
};

const run = async () => {
  const options = parseArgs(process.argv.slice(2));
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required');
  }

  const now = new Date();
  const dateKey = tunisDateKey(now);
  const cutoff = new Date(now.getTime() - ONE_DAY_MS);
  const siteBase = normalizeSiteBase();

  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  try {
    if (!options.dryRun && !options.force) {
      const existing = await Digest.findOne({
        dateKey,
        language: options.language
      }).lean();
      if (existing) {
        console.log(`Digest already posted for ${dateKey} (${options.language}); skipping.`);
        return;
      }
    }

    const stories = await Story.find({
      region: 'tunisia',
      lastUpdatedAt: { $gte: cutoff },
      $or: [
        { language: options.language },
        { languages: options.language }
      ]
    })
      .select('title sourceCount lastUpdatedAt language languages')
      .sort({ sourceCount: -1, lastUpdatedAt: -1 })
      .limit(MAX_STORIES)
      .lean();

    if (stories.length < MIN_STORIES) {
      console.log(
        `Digest skipped: only ${stories.length} qualifying stories in last 24h (minimum ${MIN_STORIES}).`
      );
      if (options.dryRun) {
        const previewPath = path.join(serverDir, 'tmp', 'digest-preview.txt');
        fs.mkdirSync(path.dirname(previewPath), { recursive: true });
        fs.writeFileSync(
          previewPath,
          `Digest preview (${dateKey}, ${options.language})\nSkipped: only ${stories.length} stories (minimum ${MIN_STORIES}).\n`,
          'utf8'
        );
      }
      return;
    }

    const storyIds = stories.map((s) => s._id);
    const summaries = await Summary.find({
      storyId: { $in: storyIds },
      language: options.language,
      status: 'ok',
      verified: true
    })
      .select('storyId status verified text')
      .lean();
    const summaryByStory = new Map(summaries.map((s) => [String(s.storyId), s]));

    const messages = buildDigestMessages(
      stories,
      summaryByStory,
      options.language,
      dateKey,
      siteBase
    );

    if (options.dryRun) {
      const previewPath = path.join(serverDir, 'tmp', 'digest-preview.txt');
      fs.mkdirSync(path.dirname(previewPath), { recursive: true });
      const content = [
        `Digest preview (${dateKey}, language=${options.language}, stories=${stories.length}, messages=${messages.length})`,
        '---',
        ...messages.map((m, idx) => `[Part ${idx + 1}, len=${m.length}]\n${m}\n`)
      ].join('\n');
      fs.writeFileSync(previewPath, content, 'utf8');
      console.log(
        `Digest dry-run complete: stories=${stories.length}, messages=${messages.length}, file=server/tmp/digest-preview.txt`
      );
      return;
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    const messageIds = [];
    for (const text of messages) {
      const res = await sendTelegramMessage({ botToken, chatId, text });
      if (res?.message_id) messageIds.push(res.message_id);
    }

    await Digest.updateOne(
      { dateKey, language: options.language },
      {
        $set: {
          messageId: messageIds[0] ?? null,
          messageIds,
          storyIds,
          postedAt: now
        }
      },
      { upsert: true }
    );

    console.log(
      `Digest posted: dateKey=${dateKey}, language=${options.language}, stories=${stories.length}, parts=${messageIds.length}.`
    );
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  console.error(`Digest failed: ${error?.message || 'Unknown error'}`);
  process.exitCode = 1;
});
