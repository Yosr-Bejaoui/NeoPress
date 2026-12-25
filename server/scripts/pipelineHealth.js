import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import FeedItem from '../models/FeedItem.js';
import Source from '../models/Source.js';
import FetchLog from '../models/FetchLog.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const serverDirectory = path.resolve(scriptDirectory, '..');
const repositoryDirectory = path.resolve(serverDirectory, '..');
const envPath = path.join(serverDirectory, '.env');
const fileEnv = fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {};
const env = { ...fileEnv, ...process.env };

if (!env.MONGODB_URI) {
  throw new Error('MONGODB_URI is missing (set in environment or server/.env)');
}

const redact = (value) =>
  String(value ?? '')
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, '[redacted MongoDB URI]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(
      /\b(password|token|secret|api[_-]?key)\b\s*[:=]\s*[^,\s;]+/gi,
      '$1=[redacted]'
    );

const asIso = (value) =>
  value instanceof Date && !Number.isNaN(value.getTime())
    ? value.toISOString()
    : 'never';

const percentageMedian = (values) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
};

const qualityPipeline = [
  {
    $set: {
      _healthTitle: {
        $convert: { input: '$title', to: 'string', onError: '', onNull: '' }
      },
      _healthSnippet: {
        $convert: { input: '$snippet', to: 'string', onError: '', onNull: '' }
      },
      _healthDate: {
        $convert: { input: '$publishedAt', to: 'date', onError: null, onNull: null }
      }
    }
  },
  {
    $facet: {
      counts: [
        {
          $group: {
            _id: null,
            missingOrInvalidPublishedAt: {
              $sum: { $cond: [{ $eq: ['$_healthDate', null] }, 1, 0] }
            },
            emptyTitle: {
              $sum: {
                $cond: [
                  {
                    $eq: [
                      { $trim: { input: '$_healthTitle' } },
                      ''
                    ]
                  },
                  1,
                  0
                ]
              }
            },
            snippetHtmlOrEntity: {
              $sum: {
                $cond: [
                  {
                    $regexMatch: {
                      input: '$_healthSnippet',
                      regex: '<[^>]+>|&(?:[A-Za-z][A-Za-z0-9]+|#(?:[0-9]+|x[0-9A-Fa-f]+));?'
                    }
                  },
                  1,
                  0
                ]
              }
            },
            snippetOver500: {
              $sum: {
                $cond: [{ $gt: [{ $strLenCP: '$_healthSnippet' }, 500] }, 1, 0]
              }
            }
          }
        }
      ],
      duplicateCanonicalUrls: [
        { $match: { canonicalUrl: { $type: 'string', $ne: '' } } },
        { $group: { _id: '$canonicalUrl', count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
        {
          $group: {
            _id: null,
            duplicateValues: { $sum: 1 },
            affectedItems: { $sum: '$count' }
          }
        }
      ],
      duplicateSourceTitles: [
        {
          $set: {
            _healthTitleTrimmed: { $trim: { input: '$_healthTitle' } }
          }
        },
        { $match: { _healthTitleTrimmed: { $ne: '' } } },
        {
          $group: {
            _id: { sourceId: '$sourceId', title: '$_healthTitleTrimmed' },
            count: { $sum: 1 }
          }
        },
        { $match: { count: { $gt: 1 } } },
        {
          $group: {
            _id: null,
            duplicatePairs: { $sum: 1 },
            affectedItems: { $sum: '$count' }
          }
        }
      ]
    }
  }
];

const run = async () => {
  await mongoose.connect(env.MONGODB_URI);
  try {
    const database = mongoose.connection.db;
    const [totalItems, sourceRows, languageRows, nullStoryItems, qualityResult] =
      await Promise.all([
        FeedItem.countDocuments(),
        FeedItem.aggregate([
          {
            $group: {
              _id: '$sourceId',
              count: { $sum: 1 },
              newestPublishedAt: { $max: '$publishedAt' }
            }
          },
          {
            $lookup: {
              from: Source.collection.collectionName,
              localField: '_id',
              foreignField: '_id',
              as: 'source'
            }
          },
          { $unwind: { path: '$source', preserveNullAndEmptyArrays: true } },
          {
            $project: {
              name: { $ifNull: ['$source.name', '[missing source]'] },
              language: { $ifNull: ['$source.language', '[unknown]'] },
              count: 1,
              newestPublishedAt: 1
            }
          },
          { $sort: { name: 1 } }
        ]),
        FeedItem.aggregate([
          { $group: { _id: '$language', count: { $sum: 1 } } },
          { $sort: { _id: 1 } }
        ]),
        FeedItem.countDocuments({
          $or: [{ storyId: null }, { storyId: { $exists: false } }]
        }),
        FeedItem.aggregate(qualityPipeline)
      ]);

    const mismatchRows = await FeedItem.aggregate([
      {
        $lookup: {
          from: Source.collection.collectionName,
          localField: 'sourceId',
          foreignField: '_id',
          as: 'source'
        }
      },
      { $unwind: '$source' },
      { $match: { $expr: { $ne: ['$language', '$source.language'] } } },
      { $count: 'count' }
    ]);

    const cutoff48Hours = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const recentSourceRows = await FeedItem.aggregate([
      { $match: { fetchedAt: { $gte: cutoff48Hours } } },
      { $group: { _id: '$sourceId', count: { $sum: 1 } } }
    ]);
    const recentItemsBySource = new Map(
      recentSourceRows.map(({ _id, count }) => [String(_id), count])
    );
    const sources = await Source.find()
      .select('name language lastStatus consecutiveFailures lastFetchedAt lastError')
      .sort({ name: 1 })
      .lean();

    const since5Days = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
    const fetchLogs = await FetchLog.find({ startedAt: { $gte: since5Days } })
      .select('sourceId startedAt status error')
      .sort({ startedAt: 1 })
      .lean();
    const runs = [];
    for (const log of fetchLogs) {
      const timestamp = new Date(log.startedAt).getTime();
      const currentRun = runs[runs.length - 1];
      if (!currentRun || timestamp - currentRun.lastLogAt > 2 * 60 * 1000) {
        runs.push({ startedAt: timestamp, lastLogAt: timestamp });
      } else {
        currentRun.lastLogAt = timestamp;
      }
    }
    const runGaps = runs.slice(1).map((run, index) => ({
      start: runs[index].startedAt,
      end: run.startedAt,
      minutes: (run.startedAt - runs[index].startedAt) / 60_000
    }));
    const failuresBySource = new Map();
    for (const log of fetchLogs) {
      if (log.status !== 'error') continue;
      const id = String(log.sourceId);
      const previous = failuresBySource.get(id);
      if (!previous) {
        failuresBySource.set(id, { count: 1, lastError: log.error });
      } else {
        previous.count += 1;
        previous.lastError = log.error;
      }
    }

    const collections = await database
      .listCollections({}, { nameOnly: true })
      .toArray();
    const storageRows = await Promise.all(
      collections.map(async ({ name }) => {
        try {
          const stats = await database.command({ collStats: name });
          return {
            name,
            count: stats.count ?? 'unavailable',
            dataSizeBytes: stats.size ?? 'unavailable',
            storageSizeBytes: stats.storageSize ?? 'unavailable'
          };
        } catch (error) {
          return { name, error: error.name || 'command failed' };
        }
      })
    );

    const quality = qualityResult[0] || {};
    const counts = quality.counts?.[0] || {};
    const duplicateCanonical = quality.duplicateCanonicalUrls?.[0] || {};
    const duplicateTitles = quality.duplicateSourceTitles?.[0] || {};
    const failures = [...failuresBySource.entries()]
      .map(([sourceId, result]) => ({
        sourceId,
        sourceName:
          sources.find((source) => String(source._id) === sourceId)?.name ||
          '[missing source]',
        count: result.count,
        lastError: redact(result.lastError || 'No error text recorded')
          .replace(/[\r\n\t]+/g, ' ')
          .slice(0, 150)
      }))
      .sort((a, b) => b.count - a.count || a.sourceName.localeCompare(b.sourceName));
    const sourceStatsById = new Map(
      sourceRows.map((row) => [String(row._id), row])
    );
    const allSourceRows = [
      ...sources.map((source) => ({
        name: source.name,
        language: source.language,
        count: sourceStatsById.get(String(source._id))?.count || 0,
        newestPublishedAt:
          sourceStatsById.get(String(source._id))?.newestPublishedAt || null
      })),
      ...sourceRows.filter(
        (row) => !sources.some((source) => String(source._id) === String(row._id))
      )
    ].sort((a, b) => a.name.localeCompare(b.name));

    const problems = [];
    const addProblem = (priority, count, text) => {
      if (count > 0) problems.push({ priority, count, text });
    };
    addProblem(100, duplicateCanonical.duplicateValues || 0, 'Duplicate canonical URLs');
    addProblem(90, mismatchRows[0]?.count || 0, 'FeedItem language differs from its Source language');
    addProblem(
      85,
      runGaps.filter((gap) => gap.minutes > 90).length,
      'Scheduler gaps longer than 90 minutes'
    );
    addProblem(
      80,
      counts.missingOrInvalidPublishedAt || 0,
      'FeedItems with missing or invalid publishedAt'
    );
    addProblem(80, counts.emptyTitle || 0, 'FeedItems with empty titles');
    addProblem(75, failures.reduce((total, entry) => total + entry.count, 0), 'FetchLog failures');
    addProblem(70, duplicateTitles.duplicatePairs || 0, 'Duplicate (sourceId, title) pairs');
    addProblem(65, counts.snippetHtmlOrEntity || 0, 'Snippets containing HTML tags or entities');
    addProblem(60, counts.snippetOver500 || 0, 'Snippets longer than 500 characters');
    const staleSources = sources.filter(
      (source) => !recentItemsBySource.has(String(source._id))
    );
    addProblem(55, staleSources.length, 'Sources with no FeedItem ingested in the last 48 hours');
    for (const row of storageRows) {
      if (row.error) addProblem(20, 1, `Storage stats unavailable for ${row.name}`);
    }
    problems.sort((a, b) => b.priority - a.priority || b.count - a.count);

    const lines = [
      '# Pipeline health report',
      '',
      `Generated: ${new Date().toISOString()}`,
      'Database connection: MONGODB_URI loaded from server/.env (value not displayed).',
      '',
      '## FeedItem counts',
      '',
      `- Total FeedItems: ${totalItems}`,
      `- Items with storyId null or missing: ${nullStoryItems}`,
      '',
      '### Per source',
      '',
      '| Source | Language | Count | Newest publishedAt |',
      '| --- | --- | ---: | --- |',
      ...allSourceRows.map(
        (row) =>
          `| ${String(row.name).replace(/\|/g, '\\|')} | ${row.language} | ${row.count} | ${asIso(row.newestPublishedAt)} |`
      ),
      '',
      '### Per language',
      '',
      '| Language | Count |',
      '| --- | ---: |',
      ...languageRows.map((row) => `| ${row._id || '[missing]'} | ${row.count} |`),
      '',
      '## Data quality',
      '',
      `- Missing or invalid publishedAt: ${counts.missingOrInvalidPublishedAt || 0}`,
      `- Empty title: ${counts.emptyTitle || 0}`,
      `- Snippet containing HTML tags or entities: ${counts.snippetHtmlOrEntity || 0}`,
      `- Snippet longer than 500 characters: ${counts.snippetOver500 || 0}`,
      `- Duplicate canonicalUrl values: ${duplicateCanonical.duplicateValues || 0} (${duplicateCanonical.affectedItems || 0} affected items; expected 0)`,
      `- Duplicate (sourceId + title) pairs: ${duplicateTitles.duplicatePairs || 0} (${duplicateTitles.affectedItems || 0} affected items)`,
      `- FeedItem language different from Source.language: ${mismatchRows[0]?.count || 0}`,
      '',
      '## Scheduler reliability (last 5 days)',
      '',
      `- FetchLog entries: ${fetchLogs.length}`,
      `- Grouped runs (logs no more than 2 minutes apart): ${runs.length}`,
      `- Median gap between runs: ${percentageMedian(runGaps.map((gap) => gap.minutes)) === null ? 'not available' : `${percentageMedian(runGaps.map((gap) => gap.minutes)).toFixed(1)} minutes`}`,
      `- Maximum gap between runs: ${runGaps.length ? `${Math.max(...runGaps.map((gap) => gap.minutes)).toFixed(1)} minutes` : 'not available'}`,
      '',
      '### Gaps longer than 90 minutes',
      '',
      ...(runGaps.filter((gap) => gap.minutes > 90).length
        ? runGaps
            .filter((gap) => gap.minutes > 90)
            .map(
              (gap) =>
                `- ${new Date(gap.start).toISOString()} to ${new Date(gap.end).toISOString()} (${gap.minutes.toFixed(1)} minutes)`
            )
        : ['- None']),
      '',
      '### Failures per source',
      '',
      '| Source | Failures | Last error (max 150 chars) |',
      '| --- | ---: | --- |',
      ...(failures.length
        ? failures.map(
            (failure) =>
              `| ${String(failure.sourceName).replace(/\|/g, '\\|')} | ${failure.count} | ${failure.lastError.replace(/\|/g, '\\|')} |`
          )
        : ['| None | 0 | - |']),
      '',
      '## Source status',
      '',
      '| Source | Last status | Consecutive failures | Last fetched | New FeedItems in last 48h |',
      '| --- | --- | ---: | --- | ---: |',
      ...sources.map((source) => {
        const newItems = recentItemsBySource.get(String(source._id)) || 0;
        return `| ${String(source.name).replace(/\|/g, '\\|')} | ${source.lastStatus || 'never'} | ${source.consecutiveFailures || 0} | ${asIso(source.lastFetchedAt)} | ${newItems}${newItems === 0 ? ' (STALE)' : ''} |`;
      }),
      '',
      '## Storage (approximate)',
      '',
      '| Collection | Documents | Data size (bytes) | Storage size (bytes) |',
      '| --- | ---: | ---: | ---: |',
      ...(storageRows.length
        ? storageRows.map((row) =>
            row.error
              ? `| ${row.name} | unavailable (${row.error}) | unavailable | unavailable |`
              : `| ${row.name} | ${row.count} | ${row.dataSizeBytes} | ${row.storageSizeBytes} |`
          )
        : ['| None found | - | - | - |']),
      '',
      '## Problems found (ranked)',
      '',
      ...(problems.length
        ? problems.map(
            (problem, index) =>
              `${index + 1}. **${problem.text}** — ${problem.count}`
          )
        : ['No problems detected by these checks.'])
    ];

    fs.writeFileSync(
      path.join(repositoryDirectory, 'PIPELINE_HEALTH.md'),
      `${lines.join('\n')}\n`,
      'utf8'
    );
    console.log(`Pipeline health report written to PIPELINE_HEALTH.md (${totalItems} FeedItems).`);
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  console.error(
    `Pipeline health report failed (${error.name || 'Error'}). Check server/.env and database access.`
  );
  process.exitCode = 1;
});
