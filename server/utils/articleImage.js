import dns from 'node:dns/promises';
import net from 'node:net';

export const safeExternalUrl = (raw) => {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
};

export const isPrivateIp = (ip) => {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd')
    ) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateIp(lower.slice(7));
    }
    return false;
  }
  return true;
};

export const isSafePublicHost = async (rawUrl) => {
  const valid = safeExternalUrl(rawUrl);
  if (!valid) return false;
  try {
    const parsed = new URL(valid);
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === 'localhost' ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return false;
    }
    if (net.isIP(hostname)) {
      return !isPrivateIp(hostname);
    }
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) return false;
    return records.every((rec) => !isPrivateIp(rec.address));
  } catch {
    return false;
  }
};

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  copy: '©',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  agrave: 'à',
  acirc: 'â',
  ccedil: 'ç',
  ocirc: 'ô',
  ugrave: 'ù',
  ucirc: 'û',
  iuml: 'ï',
  icirc: 'î',
  oelig: 'œ'
};

export const decodeHtmlEntities = (raw) =>
  String(raw || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);

const LOW_QUALITY_PATH_RE =
  /(?:^|[/_.-])(favicon|apple-touch-icon|sprite|avatar|placeholder|no[-_]?image|default[-_]?(?:img|image|thumb|og|share)|spacer|blank|pixel|tracking|badge|logo[-_]?only)(?:$|[/_.-])|(?:\/logos?\/|\.(?:svg|ico)(?:$|[?#]))/i;

const SMALL_DIM_SUFFIX_RE = /[-_](\d{2,3})x(\d{2,3})(?=\.(?:jpe?g|png|webp|avif)(?:$|[?#]))/i;

export const isLowQualityImageUrl = (rawUrl) => {
  const safe = safeExternalUrl(rawUrl);
  if (!safe) return true;
  let parsed;
  try {
    parsed = new URL(safe);
  } catch {
    return true;
  }
  const fullPath = `${parsed.pathname}${parsed.search}`;
  if (LOW_QUALITY_PATH_RE.test(fullPath)) return true;

  const suffixMatch = parsed.pathname.match(SMALL_DIM_SUFFIX_RE);
  if (suffixMatch) {
    const w = Number(suffixMatch[1]);
    const h = Number(suffixMatch[2]);
    if (w < 500 || h < 280) return true;
  }

  for (const param of ['w', 'width', 'resize']) {
    const val = parsed.searchParams.get(param);
    if (!val) continue;
    const nums = val.match(/\d+/g);
    if (nums && nums.length > 0) {
      const w = Number(nums[0]);
      if (Number.isFinite(w) && w > 0 && w < 500) return true;
    }
  }
  for (const param of ['h', 'height']) {
    const val = parsed.searchParams.get(param);
    if (!val) continue;
    const h = Number(val);
    if (Number.isFinite(h) && h > 0 && h < 280) return true;
  }

  return false;
};

const extractMetaNumber = (html, prop) => {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["'](\\d+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["'](\\d+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i')
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m && m[1]) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return null;
};

export const extractOgImage = (html, pageUrl) => {
  const ogWidth = extractMetaNumber(html, 'og:image:width');
  const ogHeight = extractMetaNumber(html, 'og:image:height');
  const ogDeclaredTooSmall =
    (ogWidth !== null && ogWidth < 500) || (ogHeight !== null && ogHeight < 280);

  const patterns = [
    { re: /<meta[^>]+(?:property|name)=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/gi, isOg: true },
    { re: /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image(?::secure_url)?["']/gi, isOg: true },
    { re: /<meta[^>]+(?:property|name)=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/gi, isOg: false },
    { re: /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']twitter:image(?::src)?["']/gi, isOg: false }
  ];

  const seen = new Set();
  for (const { re, isOg } of patterns) {
    if (isOg && ogDeclaredTooSmall) continue;
    let match;
    while ((match = re.exec(html)) !== null) {
      if (!match[1]) continue;
      const candidate = decodeHtmlEntities(match[1].trim());
      try {
        const resolved = new URL(candidate, pageUrl).toString();
        const safe = safeExternalUrl(resolved);
        if (!safe || safe.length > 1000 || seen.has(safe)) continue;
        seen.add(safe);
        if (isLowQualityImageUrl(safe)) continue;
        return safe;
      } catch {
        continue;
      }
    }
  }
  return null;
};

export const fetchOgImageForUrl = async (rawUrl, { timeoutMs = 5500, maxBytes = 256 * 1024 } = {}) => {
  let currentUrl = safeExternalUrl(rawUrl);
  if (!currentUrl) return null;

  for (let hop = 0; hop < 3; hop += 1) {
    const safeHost = await isSafePublicHost(currentUrl);
    if (!safeHost) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(currentUrl, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; NeoPressBot/1.0)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1'
        }
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) return null;
        currentUrl = safeExternalUrl(new URL(location, currentUrl).toString());
        if (!currentUrl) return null;
        continue;
      }

      if (!response.ok) return null;
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('html')) return null;

      const reader = response.body?.getReader?.();
      let html = '';
      if (!reader) {
        html = (await response.text()).slice(0, maxBytes);
      } else {
        const decoder = new TextDecoder('utf-8');
        while (html.length < maxBytes) {
          const { done, value } = await reader.read();
          if (done) break;
          html += decoder.decode(value, { stream: true });
        }
        reader.cancel().catch(() => {});
      }

      const imageUrl = extractOgImage(html, currentUrl);
      if (!imageUrl) return null;
      const imageHostSafe = await isSafePublicHost(imageUrl);
      return imageHostSafe ? imageUrl : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
};
