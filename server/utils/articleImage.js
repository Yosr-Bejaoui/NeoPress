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

export const extractOgImage = (html, pageUrl) => {
  const patterns = [
    /<meta[^>]+(?:property|name)=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image(?::secure_url)?["']/i,
    /<meta[^>]+(?:property|name)=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']twitter:image(?::src)?["']/i
  ];
  for (const regex of patterns) {
    const match = html.match(regex);
    if (match && match[1]) {
      const candidate = decodeHtmlEntities(match[1].trim());
      try {
        const resolved = new URL(candidate, pageUrl).toString();
        const safe = safeExternalUrl(resolved);
        if (safe && safe.length <= 1000) return safe;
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
