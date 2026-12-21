import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { ALLOWED_REGIONS, ALLOWED_STORY_TOPICS } from '../config/categories.js';
import FeedItem from '../models/FeedItem.js';
import Source from '../models/Source.js';
import Story from '../models/Story.js';
import Summary from '../models/Summary.js';
import {
  countTodayModelSummaries,
  dailyCapReached,
  decideSummaryRouting,
  isAllowedSummaryLanguage,
  parseAllowedTopic,
  parseSummaryRegions,
  runGroundingChecks,
  shouldSkipSourceHash,
  sourceHashForItems,
  SUMMARY_MAX_SOURCE_ITEMS,
  SUMMARY_MODEL,
  SUMMARY_PROMPT_VERSION,
  summaryPrompt,
  verifierPrompt
} from '../utils/summarize.js';

const serverDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
dotenv.config({ path: path.join(serverDirectory, '.env') });

const summarySchema = {
  type: 'OBJECT',
  properties: {
    topic: { type: 'STRING', enum: ALLOWED_STORY_TOPICS },
    summary: { type: 'STRING' }
  },
  required: ['topic', 'summary']
};
const verifierSchema = {
  type: 'OBJECT',
  properties: {
    supported: { type: 'BOOLEAN' },
    unsupported_claims: { type: 'ARRAY', items: { type: 'STRING' } }
  },
  required: ['supported', 'unsupported_claims']
};
const MIN_MODEL_REQUEST_INTERVAL_MS = 4_000;
let lastModelRequestAt = 0;

const parseOptions = (args) => {
  const options = { preview: false, limit: null, storyId: null };
  for (let index = 0; index < args.length; index += 1) {
    const [flag, inlineValue] = args[index].split(/=(.*)/s, 2);
    if (flag === '--preview') {
      options.preview = true;
      continue;
    }
    if (flag !== '--limit' && flag !== '--story') {
      throw new Error(`Unknown option: ${flag}`);
    }
    const value = inlineValue ?? args[++index];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
    if (flag === '--limit') {
      const limit = Number(value);
      if (!Number.isInteger(limit) || limit < 1) {
        throw new Error('--limit must be a positive integer');
      }
      options.limit = limit;
    } else {
      if (!mongoose.Types.ObjectId.isValid(value)) {
        throw new Error('--story must be a valid Story id');
      }
      options.storyId = value;
    }
  }
  return options;
};

const getPositiveInteger = (name, fallback, allowZero = false) => {
  const configured = process.env[name];
  const value = configured === undefined ? fallback : Number(configured);
  if (
    !Number.isInteger(value) ||
    (allowZero ? value < 0 : value < 1)
  ) {
    throw new Error(`${name} must be ${allowZero ? 'a non-negative' : 'a positive'} integer`);
  }
  return value;
};

const httpStatus = (error) =>
  Number(error?.status || error?.response?.status || error?.response?.statusCode) || null;

const retryAfterMs = (error) => {
  const headers = error?.headers || error?.response?.headers;
  const raw = headers?.get?.('retry-after-ms') || headers?.get?.('retry-after');
  if (!raw) return null;
  const milliseconds = Number(raw);
  if (Number.isFinite(milliseconds) && milliseconds >= 0) {
    return raw === headers.get('retry-after-ms') ? milliseconds : milliseconds * 1000;
  }
  const timestamp = Date.parse(raw);
  return Number.isFinite(timestamp) ? Math.max(0, timestamp - Date.now()) : null;
};

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const withRateLimitBackoff = async (operation) => {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const requestDelay =
      lastModelRequestAt + MIN_MODEL_REQUEST_INTERVAL_MS - Date.now();
    if (requestDelay > 0) await wait(requestDelay);
    lastModelRequestAt = Date.now();
    try {
      return await operation();
    } catch (error) {
      if (httpStatus(error) !== 429 || attempt === 3) throw error;
      const backoff = Math.min(60_000, 10_000 * (2 ** attempt));
      const retryAfter = retryAfterMs(error);
      await wait(Math.max(backoff, retryAfter || 0));
    }
  }
  throw new Error('Gemini request failed');
};

const responseText = (response) => {
  if (typeof response?.text === 'string') return response.text;
  if (typeof response?.text === 'function') return response.text();
  return '';
};

const generateJson = async (client, prompt, schema) => {
  const response = await withRateLimitBackoff(() =>
    client.models.generateContent({
      model: SUMMARY_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: schema,
        temperature: 0.1,
        maxOutputTokens: 512
      }
    })
  );
  return JSON.parse(responseText(response));
};

const getStoryItems = async (storyIds) => {
  if (storyIds.length === 0) return [];
  return FeedItem.find({ storyId: { $in: storyIds } })
    .select('storyId title snippet language sourceId publishedAt')
    .sort({ publishedAt: -1, _id: 1 })
    .lean();
};

const getSourceMap = async (items) => {
  const sourceIds = [...new Set(items.map((item) => String(item.sourceId)))];
  if (sourceIds.length === 0) return new Map();
  const sources = await Source.find({ _id: { $in: sourceIds } })
    .select('region summaryAllowed healthTrusted')
    .lean();
  return new Map(sources.map((source) => [String(source._id), source]));
};

const storyLanguages = (items) =>
  ['ar', 'fr', 'en'].filter((language) =>
    items.some((item) => item.language === language)
  );

const sourceItemsForPrompt = (items) =>
  [...items]
    .sort((left, right) =>
      new Date(right.publishedAt || 0) - new Date(left.publishedAt || 0) ||
      String(left._id).localeCompare(String(right._id))
    )
    .slice(0, SUMMARY_MAX_SOURCE_ITEMS)
    .map(({ title, snippet }) => ({
      title: String(title ?? ''),
      snippet: String(snippet ?? '')
    }));

const loadStoryData = async (options, regions) => {
  const filter = options.storyId
    ? { _id: new mongoose.Types.ObjectId(options.storyId) }
    : {
        lastUpdatedAt: { $gte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) },
        region: { $in: regions }
      };
  const stories = await Story.find(filter)
    .select('title region category language languages lastUpdatedAt cohesion topic')
    .sort({ lastUpdatedAt: -1, _id: 1 })
    .lean();
  const items = await getStoryItems(stories.map((story) => story._id));
  const itemsByStory = new Map();
  for (const item of items) {
    const key = String(item.storyId);
    const members = itemsByStory.get(key) || [];
    members.push(item);
    itemsByStory.set(key, members);
  }
  const sourcesById = await getSourceMap(items);
  return stories
    .map((story) => ({
      story,
      items: itemsByStory.get(String(story._id)) || []
    }))
    .filter(({ items: storyItems }) => {
      const languages = storyLanguages(storyItems);
      return languages.length > 0 && languages.every(isAllowedSummaryLanguage);
    })
    .sort((left, right) => {
      const regionOrder =
        regions.indexOf(left.story.region) - regions.indexOf(right.story.region);
      return regionOrder || new Date(right.story.lastUpdatedAt) - new Date(left.story.lastUpdatedAt);
    })
    .map((entry) => ({ ...entry, sourcesById }));
};

const loadExistingSummaries = async (storyIds) => {
  if (storyIds.length === 0) return new Map();
  const summaries = await Summary.find({ storyId: { $in: storyIds } })
    .select('storyId language status sourceHash attempts reason model createdAt updatedAt')
    .lean();
  return new Map(
    summaries.map((summary) => [
      `${String(summary.storyId)}:${summary.language}`,
      summary
    ])
  );
};

const languagesWithFreshSummaries = (entry, existingSummaries) => {
  const sourceHash = sourceHashForItems(
    entry.items,
    entry.sourcesById,
    entry.story
  );
  return {
    sourceHash,
    languages: storyLanguages(entry.items).filter((language) =>
      !shouldSkipSourceHash(
        existingSummaries.get(`${String(entry.story._id)}:${language}`),
        sourceHash
      )
    )
  };
};

const writeSummary = async ({
  story,
  language,
  items,
  sourceHash,
  status,
  text,
  reason,
  verified,
  attempts,
  model,
  now
}) => {
  await Summary.updateOne(
    { storyId: story._id, language },
    {
      $set: {
        status,
        text,
        reason,
        model,
        promptVersion: SUMMARY_PROMPT_VERSION,
        sourceItemIds: items.map((item) => item._id),
        sourceHash,
        verified,
        attempts,
        updatedAt: now
      },
      $setOnInsert: { createdAt: now }
    },
    { upsert: true, runValidators: true }
  );
};

const saveStoryRouting = async (story, topic, outcomes) => {
  if (outcomes.length === 0) return;
  const blocked = outcomes.find((outcome) => outcome.mode === 'headline_only');
  await Story.updateOne(
    { _id: story._id },
    {
      $set: {
        topic: topic || story.topic || null,
        summaryMode: blocked ? 'headline_only' : 'summary',
        headlineOnlyReason: blocked?.reason || null
      }
    }
  );
};

const evaluateLanguage = async (client, entry, language, promptItems, { ignoreSourceTerms = false } = {}) => {
  const generated = await generateJson(
    client,
    summaryPrompt(promptItems, language),
    summarySchema
  );
  const topic = parseAllowedTopic(generated.topic);
  if (!topic || typeof generated.summary !== 'string') {
    throw new Error('Invalid structured summary response');
  }
  let verifier = null;
  let verifierError = null;
  try {
    verifier = await generateJson(
      client,
      verifierPrompt(promptItems, generated.summary),
      verifierSchema
    );
  } catch (error) {
    verifierError = httpStatus(error)
      ? `verifier request failed (HTTP ${httpStatus(error)})`
      : 'verifier request failed';
  }
  const checks = runGroundingChecks(
    generated.summary,
    promptItems,
    language,
    verifier
  );
  if (verifierError) {
    checks.verifier = { passed: false, reason: verifierError };
    checks.passed = false;
    if (!checks.reason) checks.reason = `verifier: ${verifierError}`;
  }
  const sources = entry.items.map((item) => {
    const src = entry.sourcesById.get(String(item.sourceId)) || {};
    return ignoreSourceTerms ? { ...src, summaryAllowed: true } : src;
  });
  const routing = decideSummaryRouting({
    topic,
    region: entry.story.region,
    language,
    sources,
    cohesion: entry.story.cohesion,
    summary: generated.summary
  });
  const mode =
    routing.mode === 'headline_only' || !checks.passed
      ? 'headline_only'
      : 'summary';
  const reason = [...new Set([routing.reason, checks.reason].filter(Boolean))]
    .join('; ') || null;
  return {
    topic,
    summary: generated.summary,
    verifier,
    checks,
    mode,
    reason,
    verifierError
  };
};

const sourceTermsBlock = (entry) =>
  entry.items.some(
    (item) =>
      entry.sourcesById.get(String(item.sourceId))?.summaryAllowed !== true
  );

const selectedPreviewStories = (entries, limit) => {
  const eligible = entries.filter(
    ({ story, items }) =>
      story.region === 'tunisia' &&
      ['news', 'tech'].includes(story.category) &&
      storyLanguages(items).length > 0
  );
  const bucketKeys = [
    'news:ar',
    'news:fr',
    'news:cross',
    'tech:ar',
    'tech:fr',
    'tech:cross'
  ];
  const buckets = new Map(
    bucketKeys.map((key) => [
      key,
      eligible.filter(({ story, items }) => {
        const languages = storyLanguages(items);
        const group = languages.length > 1 ? 'cross' : languages[0];
        return `${story.category}:${group}` === key;
      })
    ])
  );
  const selected = [];
  const selectedIds = new Set();
  while (selected.length < limit) {
    let added = false;
    for (const key of bucketKeys) {
      const next = buckets.get(key).find(
        ({ story }) => !selectedIds.has(String(story._id))
      );
      if (!next) continue;
      selected.push(next);
      selectedIds.add(String(next.story._id));
      added = true;
      if (selected.length >= limit) break;
    }
    if (!added) break;
  }
  for (const entry of eligible) {
    if (selected.length >= limit) break;
    if (!selectedIds.has(String(entry.story._id))) {
      selected.push(entry);
      selectedIds.add(String(entry.story._id));
    }
  }
  return selected;
};

const describeCheck = (check) =>
  `${check.passed ? 'PASS' : 'FAIL'}${check.token ? ` (${check.token})` : ''}${check.reason ? ` (${check.reason})` : ''}`;

const runPreview = async (client, entries, outputPath, options) => {
  const selected = options.storyId
    ? entries.slice(0, 1)
    : selectedPreviewStories(entries, options.limit ?? 40);
  const sections = [
    `Model: ${SUMMARY_MODEL}`,
    `Prompt version: ${SUMMARY_PROMPT_VERSION}`,
    `Preview stories selected: ${selected.length}`,
    'Source-terms gating: DISABLED (preview only)',
    'Database writes: none',
    ''
  ];
  let okStories = 0;
  let headlineOnlyStories = 0;
  let languageOk = 0;
  let languageHeadlineOnly = 0;
  let groundingPassed = 0;
  let groundingFailed = 0;
  let failed = 0;
  const reasons = new Map();
  const groundingFailureCounts = {
    'number mismatch': 0,
    'proper noun': 0,
    verifier: 0,
    length: 0,
    script: 0,
    empty: 0,
    urls: 0
  };
  const worstFailures = [];

  for (const [index, entry] of selected.entries()) {
    const promptItems = sourceItemsForPrompt(entry.items);
    const languages = storyLanguages(entry.items);
    sections.push(
      `## Story ${index + 1}: ${entry.story.title}`,
      `Region: ${entry.story.region}; category: ${entry.story.category}; languages: ${languages.join(', ')}; cohesion: ${entry.story.cohesion ?? 'null'}`,
      'Source items:'
    );
    for (const item of promptItems) {
      sections.push(`- Title: ${item.title}`, `  Snippet: ${item.snippet}`);
    }

    let storyTopic = null;
    const outcomes = [];
    for (const language of languages) {
      try {
        const result = await evaluateLanguage(client, entry, language, promptItems, {
          ignoreSourceTerms: true
        });
        storyTopic ||= result.topic;
        const mode = result.mode;
        const reason = result.reason;
        if (result.verifierError) failed += 1;
        const isEmpty = !String(result.summary ?? '').trim();
        if (result.checks.passed && !isEmpty) {
          groundingPassed += 1;
        } else {
          groundingFailed += 1;
          const failedNames = [];
          if (isEmpty) {
            groundingFailureCounts.empty += 1;
            failedNames.push('empty');
          }
          if (!result.checks.numbers.passed) {
            groundingFailureCounts['number mismatch'] += 1;
            failedNames.push(`number mismatch (${result.checks.numbers.token || 'unknown'})`);
          }
          if (!result.checks.properNounsAndYears.passed) {
            groundingFailureCounts['proper noun'] += 1;
            failedNames.push(`proper noun (${result.checks.properNounsAndYears.token || 'unknown'})`);
          }
          if (!result.checks.verifier.passed) {
            groundingFailureCounts.verifier += 1;
            failedNames.push(`verifier (${result.checks.verifier.reason || 'failed'})`);
          }
          if (!result.checks.length.passed) {
            groundingFailureCounts.length += 1;
            failedNames.push(`length (${result.checks.length.reason || 'failed'})`);
          }
          if (!result.checks.script.passed) {
            groundingFailureCounts.script += 1;
            failedNames.push(`script (${result.checks.script.reason || 'failed'})`);
          }
          if (!result.checks.urls.passed) {
            groundingFailureCounts.urls += 1;
            failedNames.push('urls');
          }
          const severity =
            failedNames.length * 10 +
            (Array.isArray(result.verifier?.unsupported_claims)
              ? result.verifier.unsupported_claims.length
              : 0) +
            (!result.checks.numbers.passed ? 5 : 0) +
            (!result.checks.properNounsAndYears.passed ? 4 : 0);
          worstFailures.push({
            storyTitle: entry.story.title,
            language,
            severity,
            failedNames,
            summary: result.summary || '(empty)',
            promptItems
          });
        }
        sections.push(
          `Language: ${language}`,
          `Topic: ${result.topic}`,
          `Generated summary: ${result.summary || '(empty)'}`,
          `Checks: numbers=${describeCheck(result.checks.numbers)}; properNounsAndYears=${describeCheck(result.checks.properNounsAndYears)}; verifier=${describeCheck(result.checks.verifier)}; length=${describeCheck(result.checks.length)}; urls=${describeCheck(result.checks.urls)}; script=${describeCheck(result.checks.script)}`,
          `Preview routing (no source-terms gate): ${mode}${reason ? ` (${reason})` : ''}`,
          ''
        );
        outcomes.push({ mode, reason });
        if (mode === 'summary') languageOk += 1;
        else languageHeadlineOnly += 1;
      } catch (error) {
        failed += 1;
        groundingFailed += 1;
        languageHeadlineOnly += 1;
        const status = httpStatus(error);
        const reason = status
          ? `model/verifier request failed (HTTP ${status})`
          : 'model/verifier request failed';
        sections.push(
          `Language: ${language}`,
          `Generated summary: unavailable`,
          `Checks: numbers=NOT RUN; properNounsAndYears=NOT RUN; verifier=FAIL (${reason}); length=NOT RUN; urls=NOT RUN; script=NOT RUN`,
          `Preview routing (no source-terms gate): headline_only (${reason})`,
          ''
        );
        outcomes.push({ mode: 'headline_only', reason });
      }
    }
    const blocked = outcomes.find((outcome) => outcome.mode === 'headline_only');
    const storyMode = blocked ? 'headline_only' : 'summary';
    const storyReason = [
      ...new Set(
        outcomes
          .filter((outcome) => outcome.mode === 'headline_only')
          .map((outcome) => outcome.reason)
          .filter(Boolean)
      )
    ].join('; ') || blocked?.reason || null;
    if (storyMode === 'summary') {
      okStories += 1;
    } else {
      headlineOnlyStories += 1;
      reasons.set(
        storyReason || 'unknown',
        (reasons.get(storyReason || 'unknown') || 0) + 1
      );
    }
    sections.push(
      `Story routing: ${storyMode}${storyReason ? ` (${storyReason})` : ''}`,
      ''
    );
    sections.push(`Story topic: ${storyTopic || entry.story.topic || 'unclassified'}`, '');
  }

  worstFailures.sort((a, b) => b.severity - a.severity);
  const top5Worst = worstFailures.slice(0, 5);

  sections.push(
    '## Preview totals',
    `Prompt version: ${SUMMARY_PROMPT_VERSION}`,
    `Summary-mode stories: ${okStories}`,
    `Headline-only stories: ${headlineOnlyStories}`,
    `Summary-mode language results: ${languageOk}`,
    `Headline-only language results: ${languageHeadlineOnly}`,
    `Grounding check passed (language results): ${groundingPassed}`,
    `Grounding check failed (language results): ${groundingFailed}`,
    `Model/verifier failures: ${failed}`,
    'Grounding failure reasons:',
    ...Object.entries(groundingFailureCounts).map(([key, count]) => `- ${key}: ${count}`),
    'Headline-only reasons:',
    ...(reasons.size
      ? [...reasons.entries()].map(([reason, count]) => `- ${reason}: ${count}`)
      : ['- None']),
    '',
    '## 5 worst failures'
  );
  for (const [idx, item] of top5Worst.entries()) {
    sections.push(
      `### Failure ${idx + 1}: ${item.storyTitle} [${item.language}]`,
      `Failing checks: ${item.failedNames.join(', ')}`,
      `Summary: ${item.summary}`,
      'Source snippets:'
    );
    for (const src of item.promptItems) {
      sections.push(`- ${src.title} :: ${src.snippet}`);
    }
    sections.push('');
  }
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${sections.join('\n')}\n`, 'utf8');
  console.log(
    `Preview complete: stories=${selected.length}, okStories=${okStories}, headlineOnlyStories=${headlineOnlyStories}, groundingPassed=${groundingPassed}, groundingFailed=${groundingFailed}, failed=${failed}.`
  );
  console.log(`Grounding failure counts: ${JSON.stringify(groundingFailureCounts)}`);
  for (const [reason, count] of reasons) {
    console.log(`Preview headline-only reason: ${reason} (${count}).`);
  }
  console.log(`Preview report: ${path.relative(path.resolve(serverDirectory, '..'), outputPath)}`);
};

const runProduction = async (client, entries, existingSummaries, options) => {
  const maxPerRun = getPositiveInteger('SUMMARY_MAX_PER_RUN', 40, true);
  const maxPerDay = getPositiveInteger('SUMMARY_MAX_PER_DAY', 150);
  const tasks = [];
  for (const entry of entries) {
    const { sourceHash, languages } = languagesWithFreshSummaries(entry, existingSummaries);
    for (const language of languages) {
      tasks.push({ entry, sourceHash, language });
    }
  }
  const taskLimit = Math.min(maxPerRun, options.limit ?? maxPerRun);
  const selectedTasks = tasks.slice(0, taskLimit);
  const now = new Date();
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const todayEnd = new Date(today);
  todayEnd.setUTCDate(todayEnd.getUTCDate() + 1);
  const dailyDocs = await Summary.find({
    model: { $type: 'string', $ne: '' },
    status: { $in: ['ok', 'headline_only'] },
    $or: [
      { createdAt: { $gte: today, $lt: todayEnd } },
      { updatedAt: { $gte: today, $lt: todayEnd } }
    ]
  })
    .select('storyId language model status createdAt updatedAt')
    .lean();
  let dailyCount = countTodayModelSummaries(dailyDocs, now);
  const dailyKeys = new Set(
    dailyDocs.map((summary) => `${String(summary.storyId)}:${summary.language}`)
  );
  if (dailyCapReached(dailyCount, maxPerDay)) {
    console.log(`Daily summary cap reached: ${dailyCount}/${maxPerDay}.`);
    return;
  }

  const outcomesByStory = new Map();
  const topicByStory = new Map();
  let attempted = 0;
  let ok = 0;
  let headlineOnly = 0;
  let failed = 0;
  for (const task of selectedTasks) {
    if (dailyCapReached(dailyCount, maxPerDay)) break;
    attempted += 1;
    const { entry, sourceHash, language } = task;
    const key = String(entry.story._id);
    const languageOutcomes = outcomesByStory.get(key) || [];
    const dailyKey = `${key}:${language}`;
    const sourceItems = sourceItemsForPrompt(entry.items);
    const previous = existingSummaries.get(`${key}:${language}`);
    const attempts =
      previous?.sourceHash === sourceHash ? Number(previous.attempts || 0) + 1 : 1;
    const nowForSave = new Date();

    if (sourceTermsBlock(entry)) {
      const reason = 'source terms';
      await writeSummary({
        story: entry.story,
        language,
        items: entry.items.slice(0, SUMMARY_MAX_SOURCE_ITEMS),
        sourceHash,
        status: 'headline_only',
        text: entry.story.title,
        reason,
        verified: false,
        attempts: previous?.sourceHash === sourceHash ? Number(previous.attempts || 0) : 0,
        model: null,
        now: nowForSave
      });
      languageOutcomes.push({ mode: 'headline_only', reason });
      headlineOnly += 1;
      if (dailyKeys.delete(dailyKey)) dailyCount -= 1;
    } else {
      let result;
      try {
        result = await evaluateLanguage(client, entry, language, sourceItems);
        if (!result.topic || typeof result.summary !== 'string') {
          throw new Error('Invalid structured summary response');
        }
      } catch (error) {
        const status = httpStatus(error);
        const reason = status
          ? `model/verifier request failed (HTTP ${status})`
          : 'model/verifier request failed';
        await writeSummary({
          story: entry.story,
          language,
          items: entry.items.slice(0, SUMMARY_MAX_SOURCE_ITEMS),
          sourceHash,
          status: 'failed',
          text: entry.story.title,
          reason,
          topic: topicByStory.get(key) || entry.story.topic,
          verified: false,
          attempts,
          model: SUMMARY_MODEL,
          now: nowForSave
        });
        languageOutcomes.push({ mode: 'headline_only', reason });
        failed += 1;
        outcomesByStory.set(key, languageOutcomes);
        continue;
      }
      const topic = topicByStory.get(key) || result.topic;
      topicByStory.set(key, topic);
      if (result.verifierError) {
        await writeSummary({
          story: entry.story,
          language,
          items: entry.items.slice(0, SUMMARY_MAX_SOURCE_ITEMS),
          sourceHash,
          status: 'failed',
          text: entry.story.title,
          reason: result.reason,
          verified: false,
          attempts,
          model: SUMMARY_MODEL,
          now: nowForSave
        });
        languageOutcomes.push({ mode: 'headline_only', reason: result.reason });
        failed += 1;
        outcomesByStory.set(key, languageOutcomes);
        continue;
      }
      const status = result.mode === 'summary' ? 'ok' : 'headline_only';
      await writeSummary({
        story: entry.story,
        language,
        items: entry.items.slice(0, SUMMARY_MAX_SOURCE_ITEMS),
        sourceHash,
        status,
        text: status === 'ok' ? result.summary : entry.story.title,
        reason: result.reason,
        verified: status === 'ok',
        attempts,
        model: SUMMARY_MODEL,
        now: nowForSave
      });
      languageOutcomes.push({
        mode: status === 'ok' ? 'summary' : 'headline_only',
        reason: result.reason
      });
      if (status === 'ok') ok += 1;
      else headlineOnly += 1;
      if (!dailyKeys.has(dailyKey)) {
        dailyKeys.add(dailyKey);
        dailyCount += 1;
      }
    }
    outcomesByStory.set(key, languageOutcomes);
  }

  for (const entry of entries) {
    const key = String(entry.story._id);
    const outcomes = outcomesByStory.get(key);
    if (!outcomes?.length) continue;
    const currentHash = sourceHashForItems(
      entry.items,
      entry.sourcesById,
      entry.story
    );
    const cachedOutcomes = storyLanguages(entry.items)
      .map((language) => existingSummaries.get(`${key}:${language}`))
      .filter(
        (summary) =>
          summary?.sourceHash === currentHash &&
          ['ok', 'headline_only'].includes(summary.status)
      )
      .map((summary) => ({
        mode: summary.status === 'ok' ? 'summary' : 'headline_only',
        reason: summary.reason
      }));
    await saveStoryRouting(
      entry.story,
      topicByStory.get(key),
      [...cachedOutcomes, ...outcomes]
    );
  }
  console.log(
    `Summarization complete: tasks=${attempted}, ok=${ok}, headlineOnly=${headlineOnly}, failed=${failed}, daily=${dailyCount}/${maxPerDay}.`
  );
};

const run = async () => {
  const options = parseOptions(process.argv.slice(2));
  const maxRegions = parseSummaryRegions(process.env.SUMMARY_REGIONS || 'tunisia');
  if (
    maxRegions.length === 0 ||
    maxRegions.some((region) => !ALLOWED_REGIONS.includes(region))
  ) {
    throw new Error('SUMMARY_REGIONS contains an unsupported region');
  }
  const regions = options.preview
    ? ['tunisia', ...maxRegions.filter((region) => region !== 'tunisia')]
    : maxRegions.includes('tunisia')
      ? ['tunisia', ...maxRegions.filter((region) => region !== 'tunisia')]
      : maxRegions;
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing from server/.env');
  }
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is missing from server/.env');
  }

  const maxPerRun = getPositiveInteger('SUMMARY_MAX_PER_RUN', 40, true);
  if (!options.preview && maxPerRun === 0) {
    console.log('Summarization disabled: SUMMARY_MAX_PER_RUN=0.');
    return;
  }
  if (!options.preview) getPositiveInteger('SUMMARY_MAX_PER_DAY', 150);
  const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  console.log(`Summary model: ${SUMMARY_MODEL}.`);
  let connected = false;
  try {
    await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
    connected = true;
    const entries = await loadStoryData(options, regions);
    if (options.preview) {
      const outputPath = path.join(serverDirectory, 'tmp', 'summary-preview.txt');
      await runPreview(client, entries, outputPath, options);
      return;
    }
    const existingSummaries = await loadExistingSummaries(
      entries.map((entry) => entry.story._id)
    );
    await runProduction(client, entries, existingSummaries, options);
  } finally {
    if (connected) await mongoose.disconnect();
  }
};

run().catch((error) => {
  const status = httpStatus(error);
  console.error(
    `Story summarization failed (${error.name || 'Error'}${status ? `, HTTP ${status}` : ''}).`
  );
  process.exitCode = 1;
});
