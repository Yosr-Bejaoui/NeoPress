const rawBase = process.argv[2];
if (!rawBase) {
  console.error('Usage: npm run check:live -- <url>');
  process.exit(1);
}

const baseUrl = rawBase.replace(/\/+$/, '');
const secretPatterns = [
  /mongodb/i,
  /embedding/i,
  /AIza[0-9A-Za-z_-]{35}/,
  /sk-[0-9A-Za-z]{20,}/,
  /ghp_[0-9A-Za-z]{36}/
];

const checkUrl = async (label, url) => {
  try {
    const res = await fetch(url, { redirect: 'follow' });
    const body = await res.text();
    const leaked = secretPatterns.some((re) => re.test(body));
    const ok = res.status === 200 && !leaked;
    return {
      label,
      url,
      status: res.status,
      leak: leaked ? 'YES' : 'no',
      result: ok ? 'PASS' : 'FAIL',
      body
    };
  } catch (err) {
    return {
      label,
      url,
      status: 'ERR',
      leak: '-',
      result: 'FAIL',
      body: ''
    };
  }
};

const run = async () => {
  const results = [];
  results.push(await checkUrl('home', `${baseUrl}/`));
  results.push(await checkUrl('ar', `${baseUrl}/ar/`));
  results.push(await checkUrl('fr', `${baseUrl}/fr/`));
  const sitemapRes = await checkUrl('sitemap.xml', `${baseUrl}/sitemap.xml`);
  results.push(sitemapRes);

  const storyMatch = sitemapRes.body.match(/<loc>([^<]*\/story\/[^<]+)<\/loc>/);
  if (storyMatch) {
    results.push(await checkUrl('story', storyMatch[1]));
  } else {
    results.push({
      label: 'story',
      url: '(none in sitemap)',
      status: '-',
      leak: '-',
      result: 'FAIL',
      body: ''
    });
  }

  results.push(await checkUrl('robots.txt', `${baseUrl}/robots.txt`));
  results.push(await checkUrl('feed.xml', `${baseUrl}/feed.xml`));

  console.log('| Check | Status | Leak | Result | URL |');
  console.log('| --- | --- | --- | --- | --- |');
  let failed = 0;
  for (const r of results) {
    if (r.result !== 'PASS') failed += 1;
    console.log(`| ${r.label} | ${r.status} | ${r.leak} | ${r.result} | ${r.url} |`);
  }

  if (failed > 0) process.exitCode = 1;
};

run();
