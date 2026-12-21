import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSite } from './build.js';

const now = new Date('2026-12-21T12:00:00.000Z').getTime();
const recentIso = new Date(now - 2 * 60 * 60 * 1000).toISOString();
const oldIso = new Date(now - 6 * 24 * 60 * 60 * 1000).toISOString();

const fixtureStories = [
  {
    _id: '507f1f77bcf86cd799439011',
    title: 'توسع قطاع التكنولوجيا في تونس',
    region: 'tunisia',
    category: 'tech',
    lastUpdatedAt: recentIso,
    sources: [
      {
        outletName: 'African Manager',
        title: 'Le secteur tech progresse en Tunisie',
        language: 'fr',
        url: 'https://example.org/a1',
        snippet: 'SECRET_SNIPPET_MUST_NOT_APPEAR_1',
        publishedAt: new Date(now - 3 * 60 * 60 * 1000).toISOString()
      },
      {
        outletName: 'Mosaïque FM',
        title: 'نمو قطاع التكنولوجيا في تونس',
        language: 'ar',
        url: 'https://example.org/a2',
        snippet: 'SECRET_SNIPPET_MUST_NOT_APPEAR_2',
        publishedAt: new Date(now - 2 * 60 * 60 * 1000).toISOString()
      }
    ],
    summaries: {
      ar: {
        status: 'ok',
        verified: true,
        text: 'أظهرت البيانات نمو شركات التكنولوجيا الناشئة في تونس هذا العام.'
      },
      fr: {
        status: 'headline_only',
        verified: false,
        text: 'SHOULD_NOT_RENDER_UNVERIFIED_FR'
      }
    }
  },
  {
    _id: '507f1f77bcf86cd799439012',
    title: 'Débat budgétaire à Tunis <script>alert(1)</script>',
    region: 'tunisia',
    category: 'politics',
    lastUpdatedAt: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
    sources: [
      {
        outletName: 'Later Outlet',
        title: 'Débat budgétaire à Tunis',
        language: 'fr',
        url: 'https://example.org/b1',
        snippet: 'SECRET_SNIPPET_MUST_NOT_APPEAR_3',
        publishedAt: new Date(now - 4 * 60 * 60 * 1000).toISOString()
      },
      {
        outletName: 'Kapitalis',
        title: 'Budget 2027 en discussion',
        language: 'fr',
        url: 'https://example.org/b2',
        publishedAt: new Date(now - 8 * 60 * 60 * 1000).toISOString()
      }
    ],
    summaries: {
      ar: {
        status: 'failed',
        verified: false,
        text: 'SHOULD_NOT_RENDER_FAILED_AR'
      },
      fr: {
        status: 'ok',
        verified: false,
        text: 'SHOULD_NOT_RENDER_UNVERIFIED_OK_FR'
      }
    }
  },
  {
    _id: '507f1f77bcf86cd799439013',
    title: 'Old story that should be excluded',
    region: 'world',
    category: 'news',
    lastUpdatedAt: oldIso,
    sources: [
      {
        outletName: 'VOA',
        title: 'Old report',
        language: 'en',
        url: 'https://example.org/old'
      }
    ],
    summaries: {}
  }
];

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'neopress-site-check-'));
try {
  const result = buildSite(fixtureStories, {
    outDir: tempDir,
    siteUrl: 'https://neopress.test',
    contactEmail: 'corrections@neopress.test',
    analyticsSnippetUrl: '',
    analyticsDomain: '',
    now
  });

  assert.equal(result.storyCount, 2, 'Should include only stories from last 5 days');

  const arHome = fs.readFileSync(path.join(tempDir, 'ar', 'index.html'), 'utf8');
  const frHome = fs.readFileSync(path.join(tempDir, 'fr', 'index.html'), 'utf8');
  assert.match(arHome, /<html lang="ar" dir="rtl">/, 'Arabic page must be RTL');
  assert.match(frHome, /<html lang="fr" dir="ltr">/, 'French page must be LTR');
  assert.match(arHome, /أظهرت البيانات نمو شركات التكنولوجيا الناشئة في تونس هذا العام\./);
  assert.ok(!arHome.includes('Old story that should be excluded'));
  assert.ok(!arHome.includes('<script>alert(1)</script>'), 'Must escape HTML in titles');
  assert.ok(arHome.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(arHome.includes('بحسب مصدرين'));
  assert.ok(frHome.includes('Relayé par 2 sources'));
  assert.ok(!frHome.includes('SHOULD_NOT_RENDER_UNVERIFIED_FR'));
  assert.ok(!frHome.includes('SHOULD_NOT_RENDER_UNVERIFIED_OK_FR'));
  assert.ok(!arHome.includes('SHOULD_NOT_RENDER_FAILED_AR'));
  assert.ok(frHome.includes('Lire chez les sources'));

  // Walk all generated files and run security & source checks
  const allFiles = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else allFiles.push(full);
    }
  };
  walk(tempDir);

  const apiKeyPatterns = [
    /AIza[0-9A-Za-z_-]{35}/,
    /sk-[0-9A-Za-z]{20,}/,
    /ghp_[0-9A-Za-z]{36}/
  ];

  for (const file of allFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(tempDir, file);
    assert.ok(!/mongodb/i.test(content), `Found "mongodb" in ${rel}`);
    assert.ok(!/embedding/i.test(content), `Found "embedding" in ${rel}`);
    assert.ok(!content.includes('507f1f77bcf86cd799439011'), `Internal id leaked in ${rel}`);
    assert.ok(!content.includes('507f1f77bcf86cd799439012'), `Internal id leaked in ${rel}`);
    assert.ok(!content.includes('SECRET_SNIPPET_MUST_NOT_APPEAR'), `Snippet leaked in ${rel}`);
    assert.ok(!content.includes('SHOULD_NOT_RENDER_'), `Unverified summary leaked in ${rel}`);
    for (const pattern of apiKeyPatterns) {
      assert.ok(!pattern.test(content), `API-key-like token in ${rel}`);
    }
  }

  // Verify search JSON only has id, title, category
  const searchAr = JSON.parse(fs.readFileSync(path.join(tempDir, 'search-ar.json'), 'utf8'));
  assert.equal(searchAr.length, 2);
  for (const item of searchAr) {
    assert.deepEqual(Object.keys(item).sort(), ['category', 'id', 'title']);
  }

  // Verify story pages list all sources with rel="noopener noreferrer"
  for (const entry of searchAr) {
    for (const lang of ['ar', 'fr']) {
      const page = fs.readFileSync(path.join(tempDir, lang, 'story', entry.id, 'index.html'), 'utf8');
      const sourceObj = fixtureStories.find((s) =>
        page.includes(s.sources[0].url)
      );
      assert.ok(sourceObj, `Story page ${lang}/${entry.id} must link its first source`);
      for (const src of sourceObj.sources) {
        assert.ok(page.includes(src.outletName), `Missing outlet ${src.outletName}`);
        assert.ok(page.includes(src.title), `Missing title ${src.title}`);
        assert.ok(page.includes(src.url), `Missing url ${src.url}`);
      }
      assert.ok(page.includes('rel="noopener noreferrer"'));
    }
  }

  // Verify default noindex=true, headline-only label, earliest headline outlet, and 404.html
  assert.ok(arHome.includes('<meta name="robots" content="noindex">'));
  assert.ok(frHome.includes('<meta name="robots" content="noindex">'));
  assert.ok(arHome.includes('عنوان وروابط فقط'));
  assert.ok(frHome.includes('Titre et liens uniquement'));
  assert.ok(frHome.includes('Titre provenant de Kapitalis'));
  assert.ok(arHome.includes('العنوان من Kapitalis'));
  assert.ok(!frHome.includes('Titre provenant de Later Outlet'));
  assert.ok(fs.readFileSync(path.join(tempDir, 'robots.txt'), 'utf8').includes('Disallow: /'));
  assert.ok(fs.existsSync(path.join(tempDir, '404.html')));

  // Verify How we work & Privacy copy
  const howAr = fs.readFileSync(path.join(tempDir, 'ar', 'how-we-work', 'index.html'), 'utf8');
  const howFr = fs.readFileSync(path.join(tempDir, 'fr', 'how-we-work', 'index.html'), 'utf8');
  assert.ok(howAr.includes('إزالة'));
  assert.ok(howFr.includes('retrait'));
  assert.ok(howFr.includes('opinion'));
  const privFr = fs.readFileSync(path.join(tempDir, 'fr', 'privacy', 'index.html'), 'utf8');
  assert.ok(privFr.includes('cookieless'));

  // Verify contact page mailto
  const contactAr = fs.readFileSync(path.join(tempDir, 'ar', 'contact', 'index.html'), 'utf8');
  assert.ok(contactAr.includes('mailto:corrections@neopress.test'));

  // Second build: non-root SITE_BASE_PATH, SITE_NOINDEX=false, SITE_CNAME
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'neopress-site-base-'));
  try {
    buildSite(fixtureStories, {
      outDir: projectDir,
      siteUrl: 'https://user.github.io',
      basePath: '/NeoPress/',
      noindex: 'false',
      cname: 'news.example.com',
      contactEmail: 'corrections@neopress.test',
      now
    });
    const projAr = fs.readFileSync(path.join(projectDir, 'ar', 'index.html'), 'utf8');
    assert.ok(!projAr.includes('name="robots" content="noindex"'));
    assert.ok(projAr.includes('href="/NeoPress/styles.css"'));
    assert.ok(projAr.includes('href="/NeoPress/ar/tunisia/"'));
    assert.ok(projAr.includes('href="https://user.github.io/NeoPress/ar/"'));
    assert.ok(projAr.includes('"/NeoPress/search-ar.json"'));
    assert.ok(projAr.includes('"/NeoPress/ar/story/"'));
    const projSitemap = fs.readFileSync(path.join(projectDir, 'sitemap.xml'), 'utf8');
    assert.ok(projSitemap.includes('https://user.github.io/NeoPress/ar/'));
    const projRss = fs.readFileSync(path.join(projectDir, 'feed.xml'), 'utf8');
    assert.ok(projRss.includes('https://user.github.io/NeoPress/ar/story/'));
    const projRobots = fs.readFileSync(path.join(projectDir, 'robots.txt'), 'utf8');
    assert.ok(projRobots.includes('Allow: /'));
    assert.ok(projRobots.includes('Sitemap: https://user.github.io/NeoPress/sitemap.xml'));
    const proj404 = fs.readFileSync(path.join(projectDir, '404.html'), 'utf8');
    assert.ok(proj404.includes('href="/NeoPress/styles.css"'));
    const projCname = fs.readFileSync(path.join(projectDir, 'CNAME'), 'utf8').trim();
    assert.equal(projCname, 'news.example.com');
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }

  console.log(`Site offline check passed: pages=${result.pageCount}, stories=${result.storyCount}, files=${allFiles.length}.`);
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
