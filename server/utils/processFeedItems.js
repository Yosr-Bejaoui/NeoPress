import FeedItem from '../models/FeedItem.js';
import { canonicalUrl } from './normalizeUrl.js';

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const decodeHtmlEntities = (value) =>
  value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, entity) => {
    const normalized = entity.toLowerCase();
    if (normalized === 'amp') return '&';
    if (normalized === 'lt') return '<';
    if (normalized === 'gt') return '>';
    if (normalized === 'quot') return '"';
    if (normalized === 'apos') return "'";
    if (normalized === 'nbsp') return ' ';

    const codePoint = normalized.startsWith('#x')
      ? Number.parseInt(normalized.slice(2), 16)
      : Number.parseInt(normalized.slice(1), 10);
    return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
      ? String.fromCodePoint(codePoint)
      : match;
  });

export const makeSnippet = (description = '') =>
  decodeHtmlEntities(
    String(description)
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
  )
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);

const getPublishedAt = (item, fetchedAt) => {
  const dateValue = item.isoDate || item.pubDate;
  if (!dateValue) return fetchedAt;

  const publishedAt = new Date(dateValue);
  return Number.isNaN(publishedAt.getTime()) ? fetchedAt : publishedAt;
};

const getDuplicateWriteErrors = (error) => {
  if (Array.isArray(error?.writeErrors)) {
    return error.writeErrors.map((writeError) => writeError.code);
  }
  return error?.code === 11000 ? [11000] : [];
};

export const processFeedItems = async (
  items,
  source,
  { dryRun = false, now = new Date() } = {}
) => {
  const fetchedAt = new Date(now);
  const cutoff = fetchedAt.getTime() - MAX_AGE_MS;
  const seenCanonicalUrls = new Set();
  const candidates = [];
  let itemsSkipped = 0;
  let invalidLinks = 0;

  for (const item of items) {
    const title = typeof item?.title === 'string' ? item.title.trim() : '';
    const url = typeof item?.link === 'string' ? item.link.trim() : '';
    if (!title || !url) {
      itemsSkipped += 1;
      continue;
    }

    let normalizedUrl;
    try {
      normalizedUrl = canonicalUrl(url);
    } catch {
      invalidLinks += 1;
      itemsSkipped += 1;
      continue;
    }

    const publishedAt = getPublishedAt(item, fetchedAt);
    if (publishedAt.getTime() < cutoff || seenCanonicalUrls.has(normalizedUrl)) {
      itemsSkipped += 1;
      continue;
    }
    seenCanonicalUrls.add(normalizedUrl);

    candidates.push({
      sourceId: source._id,
      url,
      canonicalUrl: normalizedUrl,
      title,
      snippet: makeSnippet(item.description || item.contentSnippet || ''),
      publishedAt,
      language: source.language,
      region: source.region,
      category: source.category,
      fetchedAt,
      storyId: null
    });
  }

  let itemsToInsert = candidates;
  if (dryRun && candidates.length > 0) {
    const existingUrls = new Set(
      await FeedItem.distinct('canonicalUrl', {
        canonicalUrl: { $in: candidates.map((candidate) => candidate.canonicalUrl) }
      })
    );
    itemsToInsert = candidates.filter(
      (candidate) => !existingUrls.has(candidate.canonicalUrl)
    );
  }

  if (dryRun || itemsToInsert.length === 0) {
    return {
      itemsSeen: items.length,
      itemsNew: itemsToInsert.length,
      itemsSkipped,
      invalidLinks,
      itemsToInsert: dryRun ? itemsToInsert : []
    };
  }

  const operations = itemsToInsert.map((document) => ({
    updateOne: {
      filter: { canonicalUrl: document.canonicalUrl },
      update: { $setOnInsert: document },
      upsert: true
    }
  }));

  try {
    const result = await FeedItem.bulkWrite(operations, { ordered: false });
    return {
      itemsSeen: items.length,
      itemsNew: result.upsertedCount,
      itemsSkipped,
      invalidLinks,
      itemsToInsert: []
    };
  } catch (error) {
    const writeErrorCodes = getDuplicateWriteErrors(error);
    if (writeErrorCodes.length > 0 && writeErrorCodes.every((code) => code === 11000)) {
      const result = error.result;
      return {
        itemsSeen: items.length,
        itemsNew: result?.upsertedCount ?? result?.nUpserted ?? 0,
        itemsSkipped,
        invalidLinks,
        itemsToInsert: []
      };
    }
    throw error;
  }
};
