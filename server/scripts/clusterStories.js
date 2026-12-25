import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import FeedItem from '../models/FeedItem.js';
import Source from '../models/Source.js';
import Story from '../models/Story.js';
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  createEmbeddingClient,
  embedTexts
} from '../utils/geminiEmbeddings.js';
import {
  clusterItems,
  cosineSimilarity,
  minimumPairwiseCosine,
  MIN_CROSS_LANGUAGE_COSINE,
  MIN_SAME_LANGUAGE_COSINE,
  similarityToCluster,
  weakestPair
} from '../utils/clusterText.js';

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
if (!env.GEMINI_API_KEY) {
  throw new Error('GEMINI_API_KEY is missing (set in environment or server/.env)');
}

const parseOptions = (args) => {
  const options = {
    write: false,
    sweep: false,
    threshold: 0.88,
    crossThreshold: 0.88,
    sameLanguageMinLink: MIN_SAME_LANGUAGE_COSINE,
    crossLanguageMinLink: MIN_CROSS_LANGUAGE_COSINE,
    windowHours: 48,
    maxClusterSize: 6,
    limit: null,
    explain: null,
    languageA: null,
    languageB: null
  };

  for (let index = 0; index < args.length; index += 1) {
    const [flag, inlineValue] = args[index].split(/=(.*)/s, 2);
    if (flag === '--dry-run') options.write = false;
    else if (flag === '--write') options.write = true;
    else if (flag === '--sweep') options.sweep = true;
    else if (flag === '--explain') {
      const titleA = args[++index];
      const titleB = args[++index];
      if (!titleA || !titleB) throw new Error('--explain requires two titles');
      options.explain = { titleA, titleB };
    } else if (
      [
        '--threshold',
        '--cross-threshold',
        '--same-min-link',
        '--cross-min-link',
        '--window-hours',
        '--max-cluster-size',
        '--limit',
        '--language-a',
        '--language-b'
      ].includes(flag)
    ) {
      const value = inlineValue ?? args[++index];
      if (value === undefined || value.startsWith('--')) {
        throw new Error(`Missing value for ${flag}`);
      }
      if (flag === '--language-a') options.languageA = value;
      else if (flag === '--language-b') options.languageB = value;
      else {
        const number = Number(value);
        if (!Number.isFinite(number)) {
          throw new Error(`Invalid numeric value for ${flag}`);
        }
        if (
          flag === '--threshold' ||
          flag === '--cross-threshold' ||
          flag === '--same-min-link' ||
          flag === '--cross-min-link'
        ) {
          if (number < 0 || number > 1) {
            throw new Error(`${flag} must be between 0 and 1`);
          }
          if (flag === '--threshold') options.threshold = number;
          else if (flag === '--cross-threshold') options.crossThreshold = number;
          else if (flag === '--same-min-link') options.sameLanguageMinLink = number;
          else options.crossLanguageMinLink = number;
        } else if (flag === '--window-hours') {
          if (number <= 0) throw new Error('--window-hours must be greater than 0');
          options.windowHours = number;
        } else if (flag === '--max-cluster-size') {
          if (!Number.isInteger(number) || number < 2) {
            throw new Error('--max-cluster-size must be an integer of at least 2');
          }
          options.maxClusterSize = number;
        } else {
          if (!Number.isInteger(number) || number <= 0) {
            throw new Error('--limit must be a positive integer');
          }
          options.limit = number;
        }
      }
    } else {
      throw new Error(`Unknown option: ${flag}`);
    }
  }

  if (options.sweep && options.explain) {
    throw new Error('--sweep and --explain cannot be used together');
  }
  return options;
};

const validDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const dateOrder = (left, right) =>
  (validDate(left.publishedAt)?.getTime() ?? Number.MAX_SAFE_INTEGER) -
  (validDate(right.publishedAt)?.getTime() ?? Number.MAX_SAFE_INTEGER);

const formatDate = (value) => validDate(value)?.toISOString() || 'unknown';

const sourceIdsFor = (items) =>
  [...new Set(items.map((item) => String(item.sourceId)))];

const languagesFor = (items) =>
  ['ar', 'fr', 'en'].filter((language) =>
    items.some((item) => item.language === language)
  );

const oneLine = (value) =>
  String(value || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

const majorityCategory = (items) => {
  const counts = new Map();
  for (const item of items) {
    if (item.category) counts.set(item.category, (counts.get(item.category) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))[0]?.[0];
};

const earliestTimestamp = (items, fallback) => {
  const dates = items.map((item) => validDate(item.publishedAt)).filter(Boolean);
  if (dates.length > 0) return new Date(Math.min(...dates.map((date) => date.getTime())));
  const fetchedDates = items.map((item) => validDate(item.fetchedAt)).filter(Boolean);
  return fetchedDates.length > 0
    ? new Date(Math.min(...fetchedDates.map((date) => date.getTime())))
    : fallback;
};

const latestTimestamp = (items, fallback) => {
  const dates = items.map((item) => validDate(item.publishedAt)).filter(Boolean);
  if (dates.length > 0) return new Date(Math.max(...dates.map((date) => date.getTime())));
  return fallback;
};

const hasVector = (item) =>
  item.embeddingModel === EMBEDDING_MODEL &&
  Array.isArray(item.embedding) &&
  item.embedding.length === EMBEDDING_DIMENSIONS &&
  item.embedding.every(Number.isFinite);

const loadCandidates = async (options, now) => {
  let newItemsQuery = FeedItem.find({
    $or: [{ storyId: null }, { storyId: { $exists: false } }]
  })
    .select(
      'title snippet language region category sourceId publishedAt fetchedAt storyId embeddingModel +embedding'
    )
    .sort({ publishedAt: 1, _id: 1 });
  if (options.limit) newItemsQuery = newItemsQuery.limit(options.limit);

  const cutoff = new Date(now.getTime() - options.windowHours * 60 * 60 * 1000);
  const projection =
    'title snippet language region category sourceId publishedAt fetchedAt storyId embeddingModel +embedding';
  const [allNewItems, allRecentAssigned] = await Promise.all([
    newItemsQuery.lean(),
    FeedItem.find({
      storyId: { $ne: null },
      publishedAt: { $gte: cutoff }
    })
      .select(projection)
      .sort({ publishedAt: 1, _id: 1 })
      .lean()
  ]);
  const newItems = allNewItems.filter(hasVector);
  const recentAssignedItems = allRecentAssigned.filter(hasVector);
  const storyIds = [
    ...new Set(recentAssignedItems.map((item) => String(item.storyId)))
  ];
  const stories = storyIds.length > 0
    ? await Story.find({ _id: { $in: storyIds } })
        .select('title language region category firstSeenAt lastUpdatedAt itemCount sourceCount')
        .lean()
    : [];
  const storyById = new Map(stories.map((story) => [String(story._id), story]));
  const itemsByStory = new Map();
  let orphanedAssignments = 0;
  let inconsistentAssignments = 0;

  for (const item of recentAssignedItems) {
    const storyId = String(item.storyId);
    const story = storyById.get(storyId);
    if (!story) {
      orphanedAssignments += 1;
      continue;
    }
    const members = itemsByStory.get(storyId) || [];
    const languages = new Set([...members, item].map((member) => member.language));
    const validLanguages =
      languages.has(story.language) &&
      (languages.size === 1 ||
      (languages.size === 2 &&
        languages.has('ar') &&
        languages.has('fr')));
    if (item.region !== story.region || !validLanguages) {
      inconsistentAssignments += 1;
      continue;
    }
    members.push(item);
    itemsByStory.set(storyId, members);
  }

  const initialClusters = [...itemsByStory.entries()].map(([storyId, members]) => ({
    storyId: storyById.get(storyId)._id,
    story: storyById.get(storyId),
    crossLanguage: new Set(members.map((item) => item.language)).size > 1,
    members
  }));
  const sourceIds = [
    ...new Set(
      [...allNewItems, ...allRecentAssigned]
        .map((item) => item.sourceId)
        .filter(Boolean)
        .map(String)
    )
  ];
  const sources = sourceIds.length > 0
    ? await Source.find({ _id: { $in: sourceIds } }).select('name').lean()
    : [];

  return {
    allNewItems,
    allRecentAssigned,
    newItems,
    recentAssignedWithVector: recentAssignedItems.length,
    initialClusters,
    sourceNames: new Map(sources.map((source) => [String(source._id), source.name])),
    orphanedAssignments,
    inconsistentAssignments
  };
};

const applyClusters = async (clusters, now) => {
  let storiesCreated = 0;
  for (const cluster of clusters) {
    const newItems = cluster.members.filter((item) => !item.storyId);
    if (newItems.length === 0) continue;

    if (cluster.storyId) {
      const ids = newItems.map((item) => item._id);
      await FeedItem.updateMany(
        {
          _id: { $in: ids },
          $or: [{ storyId: null }, { storyId: { $exists: false } }]
        },
        { $set: { storyId: cluster.storyId } }
      );
      const assignedCount = await FeedItem.countDocuments({
        _id: { $in: ids },
        storyId: cluster.storyId
      });
      if (assignedCount !== ids.length) {
        throw new Error('Not all items were assigned to the existing story');
      }

      const allStoryItems = await FeedItem.find({ storyId: cluster.storyId })
        .select('sourceId publishedAt fetchedAt language embeddingModel +embedding')
        .lean();
      const firstItem = [...allStoryItems].sort(dateOrder)[0];
      const latest = latestTimestamp(
        allStoryItems,
        cluster.story.lastUpdatedAt || now
      );
      const update = await Story.updateOne(
        { _id: cluster.storyId },
        {
          $set: {
            itemCount: allStoryItems.length,
            sourceCount: sourceIdsFor(allStoryItems).length,
            lastUpdatedAt: latest,
            firstSeenAt: earliestTimestamp(
              allStoryItems,
              cluster.story.firstSeenAt || now
            ),
            language: firstItem?.language || cluster.story.language,
            languages: languagesFor(allStoryItems),
            cohesion: allStoryItems.every(hasVector)
              ? minimumPairwiseCosine(allStoryItems)
              : null
          }
        }
      );
      if (update.matchedCount !== 1) {
        throw new Error('The existing story disappeared during clustering');
      }
      continue;
    }

    const firstItem = [...cluster.members].sort(dateOrder)[0];
    const story = await Story.create({
      title: firstItem.title,
      language: firstItem.language,
      languages: languagesFor(cluster.members),
      region: firstItem.region,
      category: majorityCategory(cluster.members),
      firstSeenAt: earliestTimestamp(cluster.members, now),
      lastUpdatedAt: latestTimestamp(cluster.members, now),
      itemCount: cluster.members.length,
      sourceCount: sourceIdsFor(cluster.members).length,
      cohesion: minimumPairwiseCosine(cluster.members)
    });
    const ids = cluster.members.map((item) => item._id);
    await FeedItem.updateMany(
      {
        _id: { $in: ids },
        $or: [{ storyId: null }, { storyId: { $exists: false } }]
      },
      { $set: { storyId: story._id } }
    );
    const assignedCount = await FeedItem.countDocuments({
      _id: { $in: ids },
      storyId: story._id
    });
    if (assignedCount !== ids.length) {
      throw new Error('Not all items were assigned to their new story');
    }
    cluster.storyId = story._id;
    cluster.story = story.toObject();
    storiesCreated += 1;
  }
  return storiesCreated;
};

const clusterCounts = (clusters) => {
  const singletons = clusters.filter((cluster) => cluster.members.length === 1).length;
  const multiItem = clusters.filter((cluster) => cluster.members.length >= 2);
  return {
    singletons,
    multiItemClusters: multiItem.length,
    size2: multiItem.filter((cluster) => cluster.members.length === 2).length,
    size3: multiItem.filter((cluster) => cluster.members.length === 3).length,
    size4Plus: multiItem.filter((cluster) => cluster.members.length >= 4).length,
    averageSize: clusters.length === 0
      ? 0
      : clusters.reduce((total, cluster) => total + cluster.members.length, 0) /
        clusters.length
  };
};

const buildReport = ({
  clustering,
  processedItems,
  embeddedItems,
  unembeddedItems,
  storiesCreated,
  newStoryClusters,
  sourceNames,
  threshold,
  crossThreshold,
  sameLanguageMinLink,
  crossLanguageMinLink,
  windowHours,
  maxClusterSize,
  dryRun,
  orphanedAssignments,
  inconsistentAssignments
}) => {
  const counts = clusterCounts(clustering.clusters);
  const sortedClusters = [...clustering.clusters]
    .filter((cluster) => cluster.members.length >= 2)
    .sort((left, right) =>
      right.members.length - left.members.length ||
      dateOrder(left.members[0], right.members[0])
    );
  const weakLinks = sortedClusters
    .map((cluster) => ({
      cluster,
      pair: weakestPair(cluster.members)
    }))
    .filter(({ pair }) => pair && pair.similarity < 0.8);
  const sections = [
    {
      title: 'Same-language multi-item clusters',
      clusters: sortedClusters.filter((cluster) => !cluster.crossLanguage)
    },
    {
      title: 'Cross-language multi-item clusters',
      clusters: sortedClusters.filter((cluster) => cluster.crossLanguage)
    }
  ];
  const lines = [
    '# Story clustering report',
    '',
    `Generated: ${new Date().toISOString()}`,
    `Mode: ${dryRun ? 'dry-run (no database writes)' : 'write'}`,
    `Embedding model: ${EMBEDDING_MODEL} (${EMBEDDING_DIMENSIONS} dimensions)`,
    `Same-language threshold: ${threshold}`,
    `Same-language minimum-link floor: ${sameLanguageMinLink}`,
    `Cross-language threshold: ${crossThreshold}`,
    `Cross-language minimum-link floor: ${crossLanguageMinLink}`,
    `Window: ${windowHours} hours`,
    `Maximum cluster size: ${maxClusterSize}`,
    '',
    '## Summary',
    '',
    `- Unassigned FeedItems processed: ${processedItems}`,
    `- Items with current-model embeddings: ${embeddedItems}`,
    `- Items without a usable current-model embedding skipped: ${unembeddedItems}`,
    `- Candidate clusters: ${clustering.clusters.length}`,
    `- Stories created: ${storiesCreated}${dryRun ? ' (dry-run)' : ''}`,
    `- New story clusters: ${newStoryClusters}`,
    `- Singletons: ${counts.singletons}`,
    `- Multi-item clusters: ${counts.multiItemClusters}`,
    `- Clusters of size 2: ${counts.size2}`,
    `- Clusters of size 3: ${counts.size3}`,
    `- Clusters of size 4+: ${counts.size4Plus}`,
    `- Cross-language clusters: ${clustering.clusters.filter((cluster) => cluster.crossLanguage).length}`,
    `- Average cluster size: ${counts.averageSize.toFixed(2)}`,
    `- Orphaned recent story links skipped: ${orphanedAssignments}`,
    `- Items inconsistent with their Story region/language skipped: ${inconsistentAssignments}`,
    ''
  ];

  for (const section of sections) {
    lines.push(`## ${section.title}`, '');
    if (section.clusters.length === 0) {
      lines.push('None.', '');
      continue;
    }
    section.clusters.forEach((cluster, index) => {
      const members = [...cluster.members].sort(dateOrder);
      lines.push(`### Cluster ${index + 1} (${members.length} items)`, '');
      const weakest = weakestPair(members);
      if (weakest) {
        const leftTitle = oneLine(weakest.left.title);
        const rightTitle = oneLine(weakest.right.title);
        lines.push(
          `Weakest pair: ${leftTitle} / ${rightTitle} — cosine ${weakest.similarity.toFixed(4)}`,
          ''
        );
      }
      for (const item of members) {
        const sourceName = sourceNames.get(String(item.sourceId)) || 'Unknown source';
        const safeSource = sourceName.replace(/[\r\n|]/g, ' ');
        const safeTitle = oneLine(item.title);
        const similarity = similarityToCluster(item, cluster, clustering.windowMs);
        lines.push(
          `- [${safeSource} | ${item.language} | ${formatDate(item.publishedAt)}] ${safeTitle} — average cosine to cluster: ${similarity.toFixed(4)}`
        );
      }
      lines.push('');
    });
  }

  lines.push('## Singletons', '');
  const singletonClusters = clustering.clusters.filter(
    (cluster) => cluster.members.length === 1
  );
  if (singletonClusters.length === 0) {
    lines.push('None.', '');
  } else {
    for (const cluster of singletonClusters) {
      const item = cluster.members[0];
      const sourceName = sourceNames.get(String(item.sourceId)) || 'Unknown source';
      lines.push(`- [${oneLine(sourceName)} | ${item.language}] ${oneLine(item.title)}`);
    }
    lines.push('');
  }

  lines.push('## REVIEW: weak links', '');
  lines.push('### Clusters with minimum pairwise cosine below 0.80', '');
  if (weakLinks.length === 0) {
    lines.push('None.', '');
  } else {
    for (const { cluster, pair } of weakLinks) {
      const leftSource = sourceNames.get(String(pair.left.sourceId)) || 'Unknown source';
      const rightSource = sourceNames.get(String(pair.right.sourceId)) || 'Unknown source';
      lines.push(
        `- ${cluster.crossLanguage ? 'Cross-language' : 'Same-language'} cluster (${cluster.members.length} items): [${leftSource}] ${oneLine(pair.left.title)} / [${rightSource}] ${oneLine(pair.right.title)} — cosine ${pair.similarity.toFixed(4)}`
      );
    }
    lines.push('');
  }

  lines.push(
    '## REVIEW: same-source duplicate pairs below 0.90',
    ''
  );
  if (clustering.reviewDuplicatePairs.length === 0) {
    lines.push('None.', '');
  } else {
    for (const pair of clustering.reviewDuplicatePairs) {
      const leftSource = sourceNames.get(String(pair.left.sourceId)) || 'Unknown source';
      const rightSource = sourceNames.get(String(pair.right.sourceId)) || 'Unknown source';
      lines.push(
        `- [${leftSource}] ${oneLine(pair.left.title)} / [${rightSource}] ${oneLine(pair.right.title)} — cosine ${pair.similarity.toFixed(4)}`
      );
    }
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
};

const sweepThresholds = Array.from(
  { length: 11 },
  (_, index) => Number((0.7 + index * 0.02).toFixed(2))
);

const printSweepTable = (heading, values, options, varyCrossLanguage) => {
  console.log(heading);
  console.log('threshold | multi | singleton | size 2 | size 3 | size 4+');
  for (const value of values) {
    const result = clusterItems(options.items, {
      threshold: varyCrossLanguage ? options.threshold : value,
      crossThreshold: varyCrossLanguage ? value : options.crossThreshold,
      sameLanguageMinLink: options.sameLanguageMinLink,
      crossLanguageMinLink: options.crossLanguageMinLink,
      windowHours: options.windowHours,
      maxClusterSize: options.maxClusterSize,
      initialClusters: options.initialClusters
    });
    const counts = clusterCounts(result.clusters);
    console.log(
      `${value.toFixed(2)} | ${counts.multiItemClusters} | ${counts.singletons} | ${counts.size2} | ${counts.size3} | ${counts.size4Plus}`
    );
  }
};

const printLargestStories = async () => {
  const ranked = await FeedItem.aggregate([
    { $match: { storyId: { $ne: null } } },
    { $group: { _id: '$storyId', itemCount: { $sum: 1 } } },
    { $sort: { itemCount: -1, _id: 1 } },
    { $limit: 15 }
  ]);
  if (ranked.length === 0) {
    console.log('No stories found.');
    return;
  }

  const storyIds = ranked.map((entry) => entry._id);
  const [stories, items] = await Promise.all([
    Story.find({ _id: { $in: storyIds } })
      .select('title language languages')
      .lean(),
    FeedItem.find({ storyId: { $in: storyIds } })
      .select('storyId title sourceId publishedAt language')
      .sort({ publishedAt: 1, _id: 1 })
      .lean()
  ]);
  const sources = await Source.find({
    _id: { $in: [...new Set(items.map((item) => String(item.sourceId)))] }
  })
    .select('name')
    .lean();
  const storyById = new Map(stories.map((story) => [String(story._id), story]));
  const sourceById = new Map(sources.map((source) => [String(source._id), source.name]));
  const itemsByStory = new Map();
  for (const item of items) {
    const key = String(item.storyId);
    const members = itemsByStory.get(key) || [];
    members.push(item);
    itemsByStory.set(key, members);
  }

  console.log('15 largest stories (actual FeedItem counts):');
  for (const [index, entry] of ranked.entries()) {
    const story = storyById.get(String(entry._id));
    if (!story) continue;
    console.log(
      `${index + 1}. [${entry.itemCount} items | ${languagesFor(itemsByStory.get(String(entry._id)) || []).join(',')}] ${oneLine(story.title)}`
    );
    for (const item of itemsByStory.get(String(entry._id)) || []) {
      const sourceName = sourceById.get(String(item.sourceId)) || 'Unknown source';
      console.log(`   - [${oneLine(sourceName)}] ${oneLine(item.title)}`);
    }
  }
};

const printLargestClusters = (clusters, sourceNames) => {
  const largest = [...clusters]
    .sort((left, right) =>
      right.members.length - left.members.length ||
      dateOrder(left.members[0], right.members[0])
    )
    .slice(0, 15);
  console.log('15 largest clusters (members and sources):');
  largest.forEach((cluster, index) => {
    const languages = [...new Set(cluster.members.map((item) => item.language))].join(',');
    const minimum = minimumPairwiseCosine(cluster.members);
    console.log(
      `${index + 1}. size=${cluster.members.length}, languages=${languages}, crossLanguage=${cluster.crossLanguage}, minimumCosine=${minimum === null ? 'n/a' : minimum.toFixed(4)}`
    );
    for (const item of [...cluster.members].sort(dateOrder)) {
      const sourceName = sourceNames.get(String(item.sourceId)) || 'Unknown source';
      console.log(
        `   - [${oneLine(sourceName)} | ${item.language}] ${oneLine(item.title)}`
      );
    }
  });
};

const detectLanguage = (text) => {
  if (/[\u0600-\u06FF]/u.test(text)) return 'ar';
  if (
    /[àâçéèêëîïôùûüÿœæ]/i.test(text) ||
    /\b(?:le|la|les|des|du|un|une|dans|pour|avec|vers|appelle)\b/i.test(text)
  ) {
    return 'fr';
  }
  return 'en';
};

const shortText = (text) => Array.from(text).slice(0, 400).join('');

const explainPair = async (options) => {
  const { titleA, titleB } = options.explain;
  const languageA = options.languageA || detectLanguage(titleA);
  const languageB = options.languageB || detectLanguage(titleB);
  const sameLanguage = languageA === languageB;
  const crossPair =
    (languageA === 'ar' && languageB === 'fr') ||
    (languageA === 'fr' && languageB === 'ar');
  const supportedLanguagePair = sameLanguage || crossPair;
  const threshold = sameLanguage ? options.threshold : options.crossThreshold;
  const counters = { calls: 0, retries: 0 };
  const client = createEmbeddingClient(env.GEMINI_API_KEY);
  const [embeddingA, embeddingB] = await embedTexts(
    client,
    [shortText(titleA), shortText(titleB)],
    {
      onRequest: () => { counters.calls += 1; },
      onRetry: () => { counters.retries += 1; }
    }
  );
  const cosine = cosineSimilarity(embeddingA, embeddingB);
  const regionPass = true;
  const windowPass = true;
  const capPass = 2 <= options.maxClusterSize;
  const averagePass = cosine >= threshold;
  const minimumLinkThreshold = crossPair
    ? options.crossLanguageMinLink
    : options.sameLanguageMinLink;
  const minimumPass = cosine >= minimumLinkThreshold;
  const thresholdPass =
    supportedLanguagePair && averagePass && minimumPass;
  const merge = regionPass && windowPass && capPass && thresholdPass;
  console.log(
    `Explain: languages=${languageA}/${languageB}; cosine=${cosine.toFixed(4)}; average-link=${averagePass ? 'PASS' : 'BLOCK'} (threshold ${threshold.toFixed(2)}); minimum-link=${minimumPass ? 'PASS' : 'BLOCK'} (floor ${minimumLinkThreshold.toFixed(2)}); region=${regionPass ? 'PASS' : 'BLOCK'} (assumed tunisia); time-window=${windowPass ? 'PASS' : 'BLOCK'} (dates not supplied); language-pair=${supportedLanguagePair ? 'PASS' : 'BLOCK'}; cluster-size=${capPass ? 'PASS' : 'BLOCK'}; same-source-duplicate=not evaluated; cross-language=${crossPair ? 'yes' : 'no'}; result=${merge ? 'MERGE' : 'SEPARATE'}; apiCalls=${counters.calls}; retries=${counters.retries}`
  );
};

const run = async () => {
  const options = parseOptions(process.argv.slice(2));
  if (options.explain) {
    await explainPair(options);
    return;
  }

  await mongoose.connect(env.MONGODB_URI, { autoIndex: false });
  try {
    const now = new Date();
    const loaded = await loadCandidates(options, now);
    const unembeddedItems =
      loaded.allNewItems.length - loaded.newItems.length +
      loaded.allRecentAssigned.length -
      loaded.recentAssignedWithVector;
    if (options.sweep) {
      console.log(
        `Candidates with embeddings: ${loaded.newItems.length + loaded.recentAssignedWithVector}; without usable embeddings skipped: ${unembeddedItems}`
      );
      const sweepOptions = {
        items: loaded.newItems,
        initialClusters: loaded.initialClusters,
        threshold: options.threshold,
        crossThreshold: options.crossThreshold,
        sameLanguageMinLink: options.sameLanguageMinLink,
        crossLanguageMinLink: options.crossLanguageMinLink,
        windowHours: options.windowHours,
        maxClusterSize: options.maxClusterSize
      };
      printSweepTable(
        `Same-language threshold sweep (cross-language threshold fixed at ${options.crossThreshold.toFixed(2)})`,
        sweepThresholds,
        sweepOptions,
        false
      );
      printSweepTable(
        `Cross-language threshold sweep (same-language threshold fixed at ${options.threshold.toFixed(2)})`,
        sweepThresholds,
        sweepOptions,
        true
      );
      return;
    }

    const clustering = clusterItems(loaded.newItems, {
      threshold: options.threshold,
      crossThreshold: options.crossThreshold,
      sameLanguageMinLink: options.sameLanguageMinLink,
      crossLanguageMinLink: options.crossLanguageMinLink,
      windowHours: options.windowHours,
      maxClusterSize: options.maxClusterSize,
      initialClusters: loaded.initialClusters
    });
    const newStoryClusters = clustering.clusters.filter(
      (cluster) => !cluster.storyId
    ).length;
    const dryRun = !options.write;
    const storiesCreated = options.write
      ? await applyClusters(clustering.clusters, now)
      : 0;
    const report = buildReport({
      clustering,
      processedItems: loaded.allNewItems.length,
      embeddedItems: loaded.newItems.length,
      unembeddedItems,
      storiesCreated,
      newStoryClusters,
      sourceNames: loaded.sourceNames,
      threshold: options.threshold,
      crossThreshold: options.crossThreshold,
      sameLanguageMinLink: options.sameLanguageMinLink,
      crossLanguageMinLink: options.crossLanguageMinLink,
      windowHours: options.windowHours,
      maxClusterSize: options.maxClusterSize,
      dryRun,
      orphanedAssignments: loaded.orphanedAssignments,
      inconsistentAssignments: loaded.inconsistentAssignments
    });
    const reportPath = path.join(serverDirectory, 'tmp', 'cluster-report.txt');
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, report, 'utf8');
    console.log(
      `${dryRun ? 'Dry run' : 'Write'} complete: ${loaded.newItems.length} embedded unassigned items, ${loaded.allNewItems.length - loaded.newItems.length} unembedded unassigned items skipped, ${clustering.clusters.length} candidate clusters, ${storiesCreated} stories created.`
    );
    const counts = clusterCounts(clustering.clusters);
    console.log(
      `Run counts: storiesCreated=${storiesCreated}, multiItem=${counts.multiItemClusters}, singletons=${counts.singletons}, crossLanguage=${clustering.clusters.filter((cluster) => cluster.crossLanguage).length}, size2=${counts.size2}, size3=${counts.size3}, size4Plus=${counts.size4Plus}, averageSize=${counts.averageSize.toFixed(2)}.`
    );
    printLargestClusters(clustering.clusters, loaded.sourceNames);
    console.log('Report: server/tmp/cluster-report.txt');
    if (options.write && storiesCreated > 0) {
      await printLargestStories();
    }
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  const status = Number(error.status) || null;
  console.error(
    `Story clustering failed (${error.name || 'Error'}${status ? `, HTTP ${status}` : ''}).`
  );
  process.exitCode = 1;
});
