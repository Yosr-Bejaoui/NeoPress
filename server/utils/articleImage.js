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

const readUint24LE = (buf, offset) =>
  buf[offset] | (buf[offset + 1] << 8) | (buf[offset + 2] << 16);

export const parseImageDimensions = (input) => {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input || []);
  if (buf.length < 10) return null;

  // PNG: 8-byte signature + IHDR width/height at offsets 16..24
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return width > 0 && height > 0 ? { width, height, format: 'png' } : null;
  }

  // GIF: GIF87a / GIF89a width/height at offsets 6..10 (LE)
  if (
    buf.length >= 10 &&
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    const width = buf.readUInt16LE(6);
    const height = buf.readUInt16LE(8);
    return width > 0 && height > 0 ? { width, height, format: 'gif' } : null;
  }

  // WebP: RIFF....WEBP
  if (
    buf.length >= 25 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && buf.length >= 30) {
      const width = readUint24LE(buf, 24) + 1;
      const height = readUint24LE(buf, 27) + 1;
      return width > 0 && height > 0 ? { width, height, format: 'webp' } : null;
    }
    if (chunk === 'VP8 ' && buf.length >= 30) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      return width > 0 && height > 0 ? { width, height, format: 'webp' } : null;
    }
    if (chunk === 'VP8L' && buf.length >= 25 && buf[20] === 0x2f) {
      const bits = buf.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return width > 0 && height > 0 ? { width, height, format: 'webp' } : null;
    }
  }

  // JPEG: walk markers until SOF0..SOF15 (excluding DHT=0xC4, JPG=0xC8, DAC=0xCC)
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < buf.length) {
      while (offset < buf.length && buf[offset] === 0xff) offset += 1;
      if (offset >= buf.length) break;
      const marker = buf[offset];
      offset += 1;

      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > buf.length) break;

      const segmentLength = buf.readUInt16BE(offset);
      if (segmentLength < 2 || offset + segmentLength > buf.length) break;

      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc &&
        segmentLength >= 7
      ) {
        const height = buf.readUInt16BE(offset + 3);
        const width = buf.readUInt16BE(offset + 5);
        return width > 0 && height > 0 ? { width, height, format: 'jpeg' } : null;
      }

      offset += segmentLength;
    }
  }

  return null;
};

export const inspectRemoteImage = async (
  rawUrl,
  {
    minWidth = 500,
    minHeight = 280,
    minRatio = 0.85,
    maxRatio = 2.6,
    timeoutMs = 4500,
    maxBytes = 96 * 1024
  } = {}
) => {
  if (isLowQualityImageUrl(rawUrl)) {
    return { ok: false, reason: 'low_quality_url' };
  }

  let currentUrl = safeExternalUrl(rawUrl);
  if (!currentUrl) return { ok: false, reason: 'invalid_url' };

  for (let hop = 0; hop < 3; hop += 1) {
    const safeHost = await isSafePublicHost(currentUrl);
    if (!safeHost) return { ok: false, reason: 'unsafe_host' };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(currentUrl, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; NeoPressBot/1.0)',
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.1',
          Range: `bytes=0-${maxBytes - 1}`
        }
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) return { ok: false, reason: 'broken' };
        currentUrl = safeExternalUrl(new URL(location, currentUrl).toString());
        if (!currentUrl) return { ok: false, reason: 'invalid_url' };
        continue;
      }

      if (response.status === 404 || response.status === 410) {
        return { ok: false, reason: 'broken' };
      }

      // If blocked by bot protection or transient server error, don't falsely wipe the photo.
      if (!response.ok && response.status !== 206) {
        return { ok: true, unknown: true, status: response.status };
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (
        contentType &&
        (contentType.includes('svg') ||
          contentType.includes('icon') ||
          contentType.includes('text/html'))
      ) {
        return { ok: false, reason: 'unsupported_type' };
      }

      const reader = response.body?.getReader?.();
      const chunks = [];
      let total = 0;
      if (!reader) {
        const arr = new Uint8Array(await response.arrayBuffer());
        chunks.push(Buffer.from(arr.subarray(0, maxBytes)));
        total = chunks[0].length;
      } else {
        while (total < maxBytes) {
          const { done, value } = await reader.read();
          if (done) break;
          const remaining = maxBytes - total;
          const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
          chunks.push(Buffer.from(slice));
          total += slice.byteLength;
          // Try parsing early as soon as we have enough bytes.
          if (total >= 32 * 1024) {
            const partialDims = parseImageDimensions(Buffer.concat(chunks, total));
            if (partialDims) {
              reader.cancel().catch(() => {});
              const ratio = partialDims.width / partialDims.height;
              if (partialDims.width < minWidth || partialDims.height < minHeight) {
                return { ok: false, reason: 'small', ...partialDims };
              }
              if (ratio < minRatio || ratio > maxRatio) {
                return { ok: false, reason: 'ratio', ...partialDims };
              }
              return { ok: true, ...partialDims };
            }
          }
        }
        reader.cancel().catch(() => {});
      }

      const dims = parseImageDimensions(Buffer.concat(chunks, total));
      if (!dims) {
        return { ok: true, unknown: true };
      }
      const ratio = dims.width / dims.height;
      if (dims.width < minWidth || dims.height < minHeight) {
        return { ok: false, reason: 'small', ...dims };
      }
      if (ratio < minRatio || ratio > maxRatio) {
        return { ok: false, reason: 'ratio', ...dims };
      }
      return { ok: true, ...dims };
    } catch {
      return { ok: true, unknown: true };
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, reason: 'too_many_redirects' };
};

export const fetchOgImageForUrl = async (
  rawUrl,
  { timeoutMs = 5500, maxBytes = 256 * 1024, verifyDimensions = false } = {}
) => {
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
      if (!imageHostSafe) return null;
      if (verifyDimensions) {
        const check = await inspectRemoteImage(imageUrl);
        if (!check.ok) return null;
      }
      return imageUrl;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
};
