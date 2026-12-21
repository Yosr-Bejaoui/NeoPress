import assert from 'node:assert/strict';
import {
  checkNumberGrounding,
  checkProperNounAndYearGrounding,
  checkScript,
  countTodayModelSummaries,
  dailyCapReached,
  decideSummaryRouting,
  normalizeDigits,
  shouldSkipSourceHash,
  sourceHashForItems,
  SUMMARY_MODEL
} from '../utils/summarize.js';

assert.equal(normalizeDigits('١٢٣٤٥٦٧٨٩٠ ۰۱۲۳۴۵۶۷۸۹'), '1234567890 0123456789');
assert.equal(
  checkNumberGrounding('ارتفع إلى ١٬٢٣٤٫٥ في عام ٢٠٢٦.', 'وصل العدد إلى 1,234.5 في عام 2026.').passed,
  true
);
assert.deepEqual(
  checkNumberGrounding('سجل 19 حالة.', 'سجل 18 حالة.'),
  { passed: false, token: '19' }
);

assert.equal(
  checkProperNounAndYearGrounding(
    'Sousse reported the result in 2026.',
    'La ville de Soussé reported it in 2026.'
  ).passed,
  true
);
assert.deepEqual(
  checkProperNounAndYearGrounding('Tunis welcomed 2027.', 'Tunis welcomed 2026.'),
  { passed: false, token: '2027' }
);
assert.deepEqual(
  checkProperNounAndYearGrounding('Sfax reported the result.', 'Sousse reported it.'),
  { passed: false, token: 'Sfax' }
);
assert.equal(
  checkProperNounAndYearGrounding(
    'Ces décisions concernent UEFA.',
    'Trois décisions concernent UEFA.'
  ).passed,
  true
);
assert.equal(
  checkProperNounAndYearGrounding(
    "L'Agence a sanctionné l'Olympique de Marseille.",
    "L'Agence internationale a sanctionné l'Olympique de Marseille."
  ).passed,
  true
);

assert.equal(checkScript('أعلنت الوزارة عن القرار اليوم.', 'ar').passed, true);
assert.equal(checkScript('Le ministère annonce la décision.', 'fr').passed, true);
assert.equal(checkScript('The ministry made a decision.', 'ar').passed, false);

const trustedSource = {
  summaryAllowed: true,
  healthTrusted: true,
  region: 'tunisia'
};
const allowedSource = {
  summaryAllowed: true,
  healthTrusted: false,
  region: 'world'
};
const routingBase = {
  topic: 'economy',
  region: 'world',
  language: 'en',
  sources: [allowedSource],
  cohesion: 0.9,
  summary: 'The company reported the result. Officials confirmed the figures.'
};

assert.deepEqual(
  decideSummaryRouting({ ...routingBase, topic: 'politics', region: 'tunisia' }),
  { mode: 'headline_only', reason: 'sensitive topic' }
);
assert.deepEqual(
  decideSummaryRouting({
    ...routingBase,
    topic: 'justice_security',
    language: 'ar',
    sources: [trustedSource]
  }),
  { mode: 'headline_only', reason: 'sensitive topic' }
);
assert.deepEqual(
  decideSummaryRouting({
    ...routingBase,
    sources: [{ ...allowedSource, summaryAllowed: false }]
  }),
  { mode: 'headline_only', reason: 'source terms' }
);
assert.deepEqual(
  decideSummaryRouting({ ...routingBase, topic: 'health' }),
  { mode: 'headline_only', reason: 'health needs trusted sources' }
);
assert.deepEqual(
  decideSummaryRouting({ ...routingBase, cohesion: 0.8799 }),
  { mode: 'headline_only', reason: 'low cohesion' }
);
assert.deepEqual(
  decideSummaryRouting({ ...routingBase, summary: '' }),
  { mode: 'headline_only', reason: 'empty summary' }
);
assert.deepEqual(decideSummaryRouting(routingBase), { mode: 'summary', reason: null });

const item = {
  _id: 'item-1',
  sourceId: 'source-1',
  language: 'fr',
  title: 'Tunis market report',
  snippet: 'Prices changed.'
};
const sources = new Map([
  ['source-1', { summaryAllowed: true, healthTrusted: false, region: 'tunisia' }]
]);
const sourceHash = sourceHashForItems([item], sources, { region: 'tunisia', cohesion: 0.9 });
assert.equal(
  shouldSkipSourceHash({ sourceHash, status: 'ok', attempts: 1 }, sourceHash),
  true
);
assert.equal(
  shouldSkipSourceHash({ sourceHash, status: 'failed', attempts: 1 }, sourceHash),
  false
);
assert.equal(
  shouldSkipSourceHash({ sourceHash, status: 'failed', attempts: 2 }, sourceHash),
  true
);
assert.equal(
  shouldSkipSourceHash({ sourceHash: 'new-hash', status: 'ok' }, sourceHash),
  false
);
assert.notEqual(
  sourceHashForItems([{ ...item, title: 'Tunis market update' }], sources, {
    region: 'tunisia',
    cohesion: 0.9
  }),
  sourceHash
);

const today = new Date('2026-12-18T12:00:00.000Z');
const dailyDocs = [
  { model: SUMMARY_MODEL, status: 'ok', createdAt: '2026-12-18T01:00:00Z' },
  { model: SUMMARY_MODEL, status: 'headline_only', updatedAt: '2026-12-18T02:00:00Z' },
  { model: SUMMARY_MODEL, status: 'failed', createdAt: '2026-12-18T03:00:00Z' },
  { model: 'other-model', status: 'ok', createdAt: '2026-12-18T04:00:00Z' },
  { model: SUMMARY_MODEL, status: 'ok', createdAt: '2026-12-17T23:59:00Z' }
];
const dailyCount = countTodayModelSummaries(dailyDocs, today);
assert.equal(dailyCount, 3);
assert.equal(dailyCapReached(dailyCount, 3), true);
assert.equal(dailyCapReached(dailyCount, 4), false);

console.log(
  'Summary checks passed: numeric normalization, proper nouns/years, script, routing, source-hash retry/cache, and daily cap.'
);
