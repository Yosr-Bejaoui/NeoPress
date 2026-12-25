import Translation from '../models/Translation.js';
import { ALLOWED_LANGUAGES } from '../config/categories.js';

const MEMORY_CACHE_MAX = 4000;
const memoryCache = new Map();
const GOOGLE_MAX_CONCURRENT = 2;
const MYMEMORY_MAX_CONCURRENT = 4;
const REQUEST_TIMEOUT_MS = 6500;
const BULK_MAX_CHARS = 2400;
const BULK_MAX_ITEMS = 12;
const MYMEMORY_CHUNK_MAX = 420;
const DELIM = '<<<739182>>>';
const DELIM_RE = /\s*<<<\s*739182\s*>>>\s*/g;
const TRANSLATE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get';
const ARABIC_RE = /[\u0600-\u06FF]/;
const ARABIC_SEQ_RE = /[\u0600-\u06FF]{2,}/;
const LATIN_SEQ_RE = /[A-Za-z]{4,}/;
const MYMEMORY_BAD_RE = /MYMEMORY WARNING|QUERY LENGTH LIMIT|PLEASE SELECT TWO DISTINCT LANGUAGES/i;
const FRENCH_HINT_RE = /[éèêëàâîïôùûçœ«»]|(?:^|\s)(?:le|la|les|des|une|dans|pour|avec|sur|par|est|sont|aux|du|au)(?:\s|$)/i;
const FRENCH_STOPWORDS_RE = /\b(?:le|la|les|des|une|dans|pour|avec|sur|par|est|sont|aux|sous|et|selon|après|contre|vers|entre|chez|mais|qui|que|dont|deux|trois|quatre|cinq)\b/gi;
const ENGLISH_STOPWORDS_RE = /\b(?:the|and|for|with|from|that|this|will|after|against|under|over|about|into|have|has|are|was|were|not|new|how|what|why|when|who|their|could|would)\b/gi;

let googleBlockedUntil = 0;
let myMemoryBlockedUntil = 0;

const createLimiter = (max) => {
  let active = 0;
  const queue = [];
  return (fn) =>
    new Promise((resolve, reject) => {
      const run = () => {
        active += 1;
        Promise.resolve()
          .then(fn)
          .then(resolve, reject)
          .finally(() => {
            active -= 1;
            const next = queue.shift();
            if (next) next();
          });
      };
      if (active < max) run();
      else queue.push(run);
    });
};

const runGoogleLimit = createLimiter(GOOGLE_MAX_CONCURRENT);
const runMyMemoryLimit = createLimiter(MYMEMORY_MAX_CONCURRENT);

const setMemoryCache = (key, value) => {
  if (memoryCache.size >= MEMORY_CACHE_MAX) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  memoryCache.set(key, value);
};

const getMemoryCache = (key) => memoryCache.get(key) || null;

const normalizeLang = (lang) => {
  const code = String(lang || '').trim().toLowerCase();
  return ALLOWED_LANGUAGES.includes(code) ? code : null;
};

export const containsArabic = (text) => ARABIC_RE.test(String(text || ''));

/**
 * Checks whether a string is still visibly untranslated for the requested target language.
 * Catches stale partial cache rows and mislabeled/mixed-language clustered stories.
 */
export const needsTranslationForTarget = (text, targetLang) => {
  const clean = String(text || '').trim();
  const tl = normalizeLang(targetLang);
  if (!clean || !tl) return false;
  if (tl === 'ar') {
    return !ARABIC_RE.test(clean) && LATIN_SEQ_RE.test(clean);
  }
  return ARABIC_SEQ_RE.test(clean);
};

/**
 * Detects the actual script/language of an individual text snippet so mixed-language
 * stories (e.g., French headline with Arabic excerpt) are never sent with the wrong `sl`.
 */
export const detectTextLang = (text, fallbackLang) => {
  const clean = String(text || '').trim();
  if (ARABIC_RE.test(clean)) return 'ar';
  const norm = normalizeLang(fallbackLang);
  if (norm && norm !== 'ar') return norm;
  if (FRENCH_HINT_RE.test(clean)) return 'fr';
  return 'en';
};

const splitIntoChunks = (text, maxLen = 420) => {
  const str = String(text || '').trim();
  if (!str) return [];
  if (str.length <= maxLen) return [str];
  const chunks = [];
  let remaining = str;
  while (remaining.length > maxLen) {
    let idx = remaining.lastIndexOf('. ', maxLen);
    if (idx < maxLen * 0.4) idx = remaining.lastIndexOf(' ', maxLen);
    if (idx < 1) idx = maxLen;
    chunks.push(remaining.slice(0, idx + 1).trim());
    remaining = remaining.slice(idx + 1).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
};

const fetchGooglePost = async (text, sourceLang, targetLang) => {
  const clean = String(text || '').trim();
  if (!clean || Date.now() < googleBlockedUntil) return null;

  const tl = normalizeLang(targetLang);
  if (!tl) return null;
  const sl = sourceLang === 'auto' ? 'auto' : detectTextLang(clean, sourceLang);
  if (sl !== 'auto' && sl === tl && !needsTranslationForTarget(clean, tl)) return clean;

  return runGoogleLimit(async () => {
    if (Date.now() < googleBlockedUntil) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const formBody = new URLSearchParams({
        client: 'gtx',
        sl,
        tl,
        dt: 't',
        q: clean
      });
      const response = await fetch(TRANSLATE_ENDPOINT, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'User-Agent': 'Mozilla/5.0 (compatible; NeoPressBot/1.0)'
        },
        body: formBody.toString()
      });
      if (response.status === 429 || response.status === 403) {
        googleBlockedUntil = Date.now() + 90 * 1000;
        return null;
      }
      if (!response.ok) return null;
      const data = await response.json();
      if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
      const translated = data[0]
        .map((seg) => (Array.isArray(seg) ? seg[0] || '' : ''))
        .join('')
        .trim();
      return translated || null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  });
};

const fetchMyMemorySingle = async (chunk, sourceLang, targetLang) => {
  const clean = String(chunk || '').trim();
  if (!clean || Date.now() < myMemoryBlockedUntil) return null;

  const tl = normalizeLang(targetLang);
  if (!tl) return null;
  let sl = detectTextLang(clean, sourceLang);
  if (sl === tl) {
    // Pick the best opposite language if fallback matched target incorrectly
    sl = ARABIC_RE.test(clean) ? 'ar' : FRENCH_HINT_RE.test(clean) && tl !== 'fr' ? 'fr' : tl === 'en' ? 'fr' : 'en';
  }
  if (sl === tl) return clean;

  return runMyMemoryLimit(async () => {
    if (Date.now() < myMemoryBlockedUntil) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const url = new URL(MYMEMORY_ENDPOINT);
      url.searchParams.set('q', clean);
      url.searchParams.set('langpair', `${sl}|${tl}`);
      const response = await fetch(url.toString(), {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; NeoPressBot/1.0)'
        }
      });
      if (response.status === 429) {
        myMemoryBlockedUntil = Date.now() + 60 * 1000;
        return null;
      }
      if (!response.ok) return null;
      const data = await response.json();
      if (Number(data?.responseStatus) !== 200) {
        if (Number(data?.responseStatus) === 429) {
          myMemoryBlockedUntil = Date.now() + 60 * 1000;
        }
        return null;
      }
      const translated = String(data?.responseData?.translatedText || '').trim();
      if (!translated || MYMEMORY_BAD_RE.test(translated)) return null;
      return translated;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  });
};

const fetchMyMemoryChunked = async (text, sourceLang, targetLang) => {
  const clean = String(text || '').trim();
  if (!clean) return '';
  const chunks = splitIntoChunks(clean, MYMEMORY_CHUNK_MAX);
  const parts = await Promise.all(chunks.map((c) => fetchMyMemorySingle(c, sourceLang, targetLang)));
  if (parts.some((p) => !p)) return null;
  return parts.join(' ').trim() || null;
};

const translateSingleCached = async (text, sourceLang, targetLang) => {
  const clean = String(text || '').trim();
  const tl = normalizeLang(targetLang);
  if (!clean || !tl) return clean;

  const sl = detectTextLang(clean, sourceLang);
  if (sl === tl && !needsTranslationForTarget(clean, tl)) return clean;

  const cacheKey = `txt:${sl}:${tl}:${clean}`;
  const hit = getMemoryCache(cacheKey);
  if (hit && !needsTranslationForTarget(hit, tl)) return hit;

  // 1. Try Google if not rate-limited
  if (Date.now() >= googleBlockedUntil) {
    let googleOut = null;
    if (clean.length > 1800) {
      const parts = splitIntoChunks(clean, 1800);
      const out = await Promise.all(parts.map((p) => fetchGooglePost(p, sl, tl)));
      if (out.every(Boolean)) googleOut = out.join(' ').trim();
    } else {
      googleOut = await fetchGooglePost(clean, sl, tl);
    }

    if (googleOut && !needsTranslationForTarget(googleOut, tl)) {
      if (googleOut !== clean) setMemoryCache(cacheKey, googleOut);
      return googleOut;
    }
  }

  // 2. Automatic MyMemory fallback (handles Google 429 seamlessly)
  const mmOut = await fetchMyMemoryChunked(clean, sl, tl);
  if (mmOut && !needsTranslationForTarget(mmOut, tl)) {
    if (mmOut !== clean) setMemoryCache(cacheKey, mmOut);
    return mmOut;
  }

  return clean;
};

const translateGroupRobust = async (items, sourceLang, targetLang) => {
  if (items.length === 0) return [];
  if (items.length === 1) {
    return [await translateSingleCached(items[0], sourceLang, targetLang)];
  }

  // Skip straight to parallel MyMemory fallback while Google circuit-breaker is open
  if (Date.now() < googleBlockedUntil) {
    return Promise.all(items.map((item) => translateSingleCached(item, sourceLang, targetLang)));
  }

  const joined = items.join(`\n\n${DELIM}\n\n`);
  const translated = await fetchGooglePost(joined, sourceLang, targetLang);

  if (!translated) {
    // Google returned 429 or failed — switch smoothly to MyMemory for this batch
    return Promise.all(items.map((item) => translateSingleCached(item, sourceLang, targetLang)));
  }

  const parts = translated.split(DELIM_RE).map((p) => p.trim());
  if (parts.length === items.length && parts.every(Boolean)) {
    const output = new Array(items.length);
    const retries = [];
    for (let i = 0; i < items.length; i += 1) {
      if (needsTranslationForTarget(parts[i], targetLang)) {
        retries.push(i);
      } else {
        output[i] = parts[i];
        if (parts[i] !== items[i]) {
          setMemoryCache(`txt:${sourceLang}:${targetLang}:${items[i]}`, parts[i]);
        }
      }
    }
    if (retries.length > 0) {
      await Promise.all(
        retries.map(async (idx) => {
          output[idx] = await translateSingleCached(items[idx], sourceLang, targetLang);
        })
      );
    }
    return output;
  }

  // Delimiter mismatch: split group in half and retry
  const mid = Math.ceil(items.length / 2);
  const [left, right] = await Promise.all([
    translateGroupRobust(items.slice(0, mid), sourceLang, targetLang),
    translateGroupRobust(items.slice(mid), sourceLang, targetLang)
  ]);
  return [...left, ...right];
};

export const translateTextsBulk = async (texts, sourceLang, targetLang) => {
  if (!Array.isArray(texts) || texts.length === 0) return [];
  const tl = normalizeLang(targetLang);
  if (!tl) return texts.map((t) => String(t || '').trim());

  const results = new Array(texts.length);
  const missingByActualLang = new Map();

  for (let i = 0; i < texts.length; i += 1) {
    const clean = String(texts[i] || '').trim();
    if (!clean) {
      results[i] = '';
      continue;
    }

    const actualSl = detectTextLang(clean, sourceLang);
    if (actualSl === tl && !needsTranslationForTarget(clean, tl)) {
      results[i] = clean;
      continue;
    }

    const cacheKey = `txt:${actualSl}:${tl}:${clean}`;
    const hit = getMemoryCache(cacheKey);
    if (hit && !needsTranslationForTarget(hit, tl)) {
      results[i] = hit;
      continue;
    }

    if (clean.length > 1800) {
      results[i] = null;
      const bucket = missingByActualLang.get('__long') || [];
      bucket.push({ key: `__long_${i}`, text: clean, pos: [i], sl: actualSl, long: true });
      missingByActualLang.set('__long', bucket);
      continue;
    }

    const map = missingByActualLang.get(actualSl) || new Map();
    if (!map.has(clean)) {
      map.set(clean, { key: clean, text: clean, pos: [i], sl: actualSl, long: false });
    } else {
      map.get(clean).pos.push(i);
    }
    missingByActualLang.set(actualSl, map);
  }

  const tasks = [];

  for (const [groupKey, groupVal] of missingByActualLang.entries()) {
    if (groupKey === '__long') {
      for (const item of groupVal) {
        tasks.push(
          translateSingleCached(item.text, item.sl, tl).then((val) => {
            for (const p of item.pos) results[p] = val;
          })
        );
      }
      continue;
    }

    const items = [...groupVal.values()];
    const batches = [];
    let current = [];
    let currentChars = 0;

    for (const item of items) {
      const len = item.text.length + DELIM.length + 4;
      if (
        current.length > 0 &&
        (current.length >= BULK_MAX_ITEMS || currentChars + len > BULK_MAX_CHARS)
      ) {
        batches.push(current);
        current = [];
        currentChars = 0;
      }
      current.push(item);
      currentChars += len;
    }
    if (current.length > 0) batches.push(current);

    for (const batch of batches) {
      tasks.push(
        translateGroupRobust(
          batch.map((b) => b.text),
          groupKey,
          tl
        ).then((translatedList) => {
          for (let i = 0; i < batch.length; i += 1) {
            const value = translatedList[i] || batch[i].text;
            for (const p of batch[i].pos) results[p] = value;
          }
        })
      );
    }
  }

  await Promise.all(tasks);
  return results.map((val, idx) => val ?? String(texts[idx] || '').trim());
};

export const translateText = async (text, sourceLang, targetLang) => {
  return translateSingleCached(text, sourceLang, targetLang);
};

export const translateParagraphs = async (paragraphs, sourceLang, targetLang) => {
  if (!Array.isArray(paragraphs) || paragraphs.length === 0) return [];
  return translateTextsBulk(paragraphs, sourceLang, targetLang);
};

export const getCachedTranslationsMap = async (entityIds, targetLang, entityType = 'story') => {
  const tl = normalizeLang(targetLang);
  if (!tl || !Array.isArray(entityIds) || entityIds.length === 0) {
    return new Map();
  }
  const map = new Map();
  const missingIds = [];

  for (const id of entityIds) {
    const key = `${entityType}:${id}:${tl}`;
    const hit = getMemoryCache(key);
    if (hit) {
      map.set(id, hit);
    } else {
      missingIds.push(id);
    }
  }

  if (missingIds.length > 0) {
    try {
      const docs = await Translation.find({
        entityType,
        entityId: { $in: missingIds },
        targetLang: tl
      })
        .select('entityId sourceLang title excerpt description paragraphs')
        .lean();

      for (const doc of docs) {
        const entry = {
          sourceLang: doc.sourceLang,
          title: doc.title || '',
          excerpt: doc.excerpt || '',
          description: doc.description || '',
          paragraphs: Array.isArray(doc.paragraphs) ? doc.paragraphs : []
        };
        map.set(doc.entityId, entry);
        setMemoryCache(`${entityType}:${doc.entityId}:${tl}`, entry);
      }
    } catch {
      // Ignore DB read issues and fall back gracefully
    }
  }

  return map;
};

export const translateAndSaveEntity = async ({
  entityType = 'story',
  entityId,
  sourceLang = 'auto',
  targetLang,
  title = '',
  excerpt = '',
  description = '',
  paragraphs = []
}) => {
  const id = String(entityId || '').trim();
  const tl = normalizeLang(targetLang);
  const sl = normalizeLang(sourceLang) || 'auto';
  if (!id || !tl) return null;

  const cacheKey = `${entityType}:${id}:${tl}`;
  const memHit = getMemoryCache(cacheKey);
  const validMemTitle = memHit?.title && !needsTranslationForTarget(memHit.title, tl);
  const validMemExcerpt = memHit?.excerpt && !needsTranslationForTarget(memHit.excerpt, tl);
  const validMemParas =
    Array.isArray(memHit?.paragraphs) &&
    memHit.paragraphs.length > 0 &&
    !memHit.paragraphs.some((p) => needsTranslationForTarget(p, tl));

  if (
    memHit &&
    (!title || validMemTitle) &&
    (!excerpt || validMemExcerpt) &&
    (!paragraphs.length || validMemParas)
  ) {
    return memHit;
  }

  let existing = null;
  try {
    existing = await Translation.findOne({ entityType, entityId: id, targetLang: tl }).lean();
  } catch {
    existing = null;
  }

  const goodExistingTitle =
    existing?.title && !needsTranslationForTarget(existing.title, tl) ? existing.title : '';
  const goodExistingExcerpt =
    existing?.excerpt && !needsTranslationForTarget(existing.excerpt, tl) ? existing.excerpt : '';
  const goodExistingDesc =
    existing?.description && !needsTranslationForTarget(existing.description, tl)
      ? existing.description
      : '';
  const goodExistingParas =
    Array.isArray(existing?.paragraphs) &&
    existing.paragraphs.length > 0 &&
    !existing.paragraphs.some((p) => needsTranslationForTarget(p, tl))
      ? existing.paragraphs
      : [];

  const needTitle = Boolean(title && !goodExistingTitle);
  const needExcerpt = Boolean(excerpt && !goodExistingExcerpt);
  const needDescription = Boolean(description && !goodExistingDesc);
  const needParagraphs = Boolean(paragraphs.length > 0 && goodExistingParas.length === 0);

  const payload = [];
  const slots = {};
  if (needTitle) {
    slots.title = payload.length;
    payload.push(title);
  }
  if (needExcerpt) {
    slots.excerpt = payload.length;
    payload.push(excerpt);
  }
  if (needDescription) {
    slots.description = payload.length;
    payload.push(description);
  }
  if (needParagraphs) {
    slots.paragraphsStart = payload.length;
    slots.paragraphsLen = paragraphs.length;
    for (const p of paragraphs) payload.push(p);
  }

  const translatedPayload =
    payload.length > 0 ? await translateTextsBulk(payload, sl, tl) : [];

  const rawTitle = goodExistingTitle || (needTitle ? translatedPayload[slots.title] : '');
  const rawExcerpt = goodExistingExcerpt || (needExcerpt ? translatedPayload[slots.excerpt] : '');
  const rawDescription =
    goodExistingDesc || (needDescription ? translatedPayload[slots.description] : '');
  const rawParagraphs =
    goodExistingParas.length > 0
      ? goodExistingParas
      : needParagraphs
        ? translatedPayload.slice(slots.paragraphsStart, slots.paragraphsStart + slots.paragraphsLen)
        : [];

  const nextTitle = rawTitle && !needsTranslationForTarget(rawTitle, tl) ? rawTitle : goodExistingTitle;
  const nextExcerpt =
    rawExcerpt && !needsTranslationForTarget(rawExcerpt, tl) ? rawExcerpt : goodExistingExcerpt;
  const nextDescription =
    rawDescription && !needsTranslationForTarget(rawDescription, tl)
      ? rawDescription
      : goodExistingDesc;
  const nextParagraphs =
    rawParagraphs.length > 0 && !rawParagraphs.some((p) => needsTranslationForTarget(p, tl))
      ? rawParagraphs
      : goodExistingParas;

  const result = {
    sourceLang: sl,
    title: nextTitle,
    excerpt: nextExcerpt,
    description: nextDescription,
    paragraphs: nextParagraphs
  };

  const hasContent = Boolean(nextTitle || nextExcerpt || nextDescription || nextParagraphs.length);
  if (hasContent) {
    if ((!title || nextTitle) && (!excerpt || nextExcerpt) && (!paragraphs.length || nextParagraphs.length)) {
      setMemoryCache(cacheKey, result);
    }
    const updateFields = { sourceLang: sl, provider: 'multi', updatedAt: new Date() };
    if (nextTitle) updateFields.title = nextTitle;
    if (nextExcerpt) updateFields.excerpt = nextExcerpt;
    if (nextDescription) updateFields.description = nextDescription;
    if (nextParagraphs.length > 0) updateFields.paragraphs = nextParagraphs;

    try {
      await Translation.findOneAndUpdate(
        { entityType, entityId: id, targetLang: tl },
        {
          $set: updateFields,
          $setOnInsert: { createdAt: new Date() }
        },
        { upsert: true }
      );
    } catch {
      // Ignore write failures cleanly
    }
  }

  return result;
};

export const isBadCachedTranslation = (orig, trans, sourceLang, targetLang) => {
  const t = String(trans || '').trim();
  const tl = normalizeLang(targetLang);
  if (!t || !tl) return true;
  if (needsTranslationForTarget(t, tl)) return true;

  const o = String(orig || '').trim();
  const sl = normalizeLang(sourceLang);
  if (o && sl && sl !== tl && o.length >= 20) {
    const oNorm = o.toLowerCase().replace(/\s+/g, ' ');
    const tNorm = t.toLowerCase().replace(/\s+/g, ' ');
    const words = o.split(/\s+/).filter(Boolean);
    if (oNorm === tNorm && words.length >= 3) return true;
  }

  if (tl === 'en' && sl === 'fr') {
    const frMatches = (t.match(FRENCH_STOPWORDS_RE) || []).length;
    if (frMatches >= 3) return true;
  }
  if (tl === 'fr' && sl === 'en') {
    const enMatches = (t.match(ENGLISH_STOPWORDS_RE) || []).length;
    if (enMatches >= 3) return true;
  }
  return false;
};

export const isStaleExcerptTranslation = (orig, trans) => {
  const o = String(orig || '').trim();
  const t = String(trans || '').trim();
  if (!o || !t) return false;
  const ratio = t.length / o.length;
  if (o.length >= 60 && (ratio < 0.45 || ratio > 2.4)) return true;
  const origNums = new Set(o.match(/\d{2,}/g) || []);
  const transNums = new Set(t.match(/\d{2,}/g) || []);
  if (origNums.size > 0 || transNums.size > 0) {
    for (const n of origNums) {
      if (!transNums.has(n)) return true;
    }
    for (const n of transNums) {
      if (!origNums.has(n)) return true;
    }
  }
  return false;
};

/**
 * Fast multi-story batch translation with:
 * - Per-field script detection (fixes mixed FR/AR clusters)
 * - Untranslated-cache validation
 * - Automatic Google -> MyMemory fallback on 429
 * - Safe partial field updates (never overwrites good cached fields with empty values)
 */
export const batchTranslateAndSave = async (entries, targetLang) => {
  const tl = normalizeLang(targetLang);
  if (!tl || !Array.isArray(entries) || entries.length === 0) {
    return {};
  }

  const results = {};
  const byType = { story: [], article: [] };

  for (const entry of entries) {
    const type = entry.entityType === 'article' ? 'article' : 'story';
    const id = String(entry.entityId || '').trim();
    const sl = normalizeLang(entry.sourceLang) || 'auto';
    if (!id) continue;
    const titleNeedsTr =
      Boolean(entry.title) && (sl !== tl || needsTranslationForTarget(entry.title, tl));
    const excerptNeedsTr =
      Boolean(entry.excerpt) && (sl !== tl || needsTranslationForTarget(entry.excerpt, tl));
    if (!titleNeedsTr && !excerptNeedsTr) continue;
    byType[type].push({ ...entry, entityType: type, entityId: id, sourceLang: sl });
  }

  const bulkOps = [];

  await Promise.all(
    ['story', 'article'].map(async (entityType) => {
      const list = byType[entityType];
      if (list.length === 0) return;

      const existingMap = await getCachedTranslationsMap(
        list.map((e) => e.entityId),
        tl,
        entityType
      );

      const textQueue = [];
      const refs = [];

      for (const entry of list) {
        const cached = existingMap.get(entry.entityId);
        const goodTitle =
          cached?.title && !isBadCachedTranslation(entry.title, cached.title, entry.sourceLang, tl)
            ? cached.title
            : '';
        const goodExcerpt =
          cached?.excerpt &&
          !isBadCachedTranslation(entry.excerpt, cached.excerpt, entry.sourceLang, tl) &&
          !isStaleExcerptTranslation(entry.excerpt, cached.excerpt)
            ? cached.excerpt
            : '';

        const needTitle =
          Boolean(entry.title) &&
          !goodTitle &&
          (entry.sourceLang !== tl || needsTranslationForTarget(entry.title, tl));
        const needExcerpt =
          Boolean(entry.excerpt) &&
          !goodExcerpt &&
          (entry.sourceLang !== tl || needsTranslationForTarget(entry.excerpt, tl));

        if (!needTitle && !needExcerpt) {
          results[entry.responseKey || entry.entityId] = {
            title: goodTitle || entry.title,
            excerpt: goodExcerpt || entry.excerpt,
            displayLanguage: tl,
            originalLanguage: entry.sourceLang,
            translated: true
          };
          continue;
        }

        const titleIdx = needTitle ? textQueue.length : -1;
        if (titleIdx >= 0) textQueue.push(entry.title);

        const excerptIdx = needExcerpt ? textQueue.length : -1;
        if (excerptIdx >= 0) textQueue.push(entry.excerpt);

        refs.push({ entry, cached, goodTitle, goodExcerpt, titleIdx, excerptIdx });
      }

      if (textQueue.length === 0) return;

      const translated = await translateTextsBulk(textQueue, 'auto', tl);

      for (const { entry, cached, goodTitle, goodExcerpt, titleIdx, excerptIdx } of refs) {
        const rawNextTitle = titleIdx >= 0 ? translated[titleIdx] : goodTitle || entry.title;
        const rawNextExcerpt =
          excerptIdx >= 0 ? translated[excerptIdx] : goodExcerpt || entry.excerpt;

        const nextTitle =
          rawNextTitle && !isBadCachedTranslation(entry.title, rawNextTitle, entry.sourceLang, tl)
            ? rawNextTitle
            : goodTitle;
        const nextExcerpt =
          rawNextExcerpt &&
          !isBadCachedTranslation(entry.excerpt, rawNextExcerpt, entry.sourceLang, tl) &&
          !isStaleExcerptTranslation(entry.excerpt, rawNextExcerpt)
            ? rawNextExcerpt
            : goodExcerpt;

        const hasValidTitle = Boolean(nextTitle);
        const hasValidExcerpt = Boolean(nextExcerpt);
        if (!hasValidTitle && !hasValidExcerpt) continue;

        const nextDescription =
          cached?.description && !needsTranslationForTarget(cached.description, tl)
            ? cached.description
            : '';
        const nextParagraphs = Array.isArray(cached?.paragraphs) ? cached.paragraphs : [];

        if (hasValidTitle && (!entry.excerpt || hasValidExcerpt)) {
          setMemoryCache(`${entityType}:${entry.entityId}:${tl}`, {
            sourceLang: entry.sourceLang,
            title: nextTitle,
            excerpt: nextExcerpt,
            description: nextDescription,
            paragraphs: nextParagraphs
          });
        }

        results[entry.responseKey || entry.entityId] = {
          title: nextTitle || entry.title,
          excerpt: nextExcerpt || entry.excerpt,
          displayLanguage: tl,
          originalLanguage: entry.sourceLang,
          translated: Boolean(nextTitle)
        };

        const setFields = {
          sourceLang: entry.sourceLang,
          provider: 'multi',
          updatedAt: new Date()
        };
        if (nextTitle) setFields.title = nextTitle;
        if (nextExcerpt) setFields.excerpt = nextExcerpt;

        bulkOps.push({
          updateOne: {
            filter: { entityType, entityId: entry.entityId, targetLang: tl },
            update: {
              $set: setFields,
              $setOnInsert: { createdAt: new Date() }
            },
            upsert: true
          }
        });
      }
    })
  );

  if (bulkOps.length > 0) {
    try {
      await Translation.bulkWrite(bulkOps, { ordered: false });
    } catch {
      // Ignore transient DB write failures cleanly
    }
  }

  return results;
};
