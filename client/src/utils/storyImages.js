const CATEGORY_IMAGE_POOLS = {
  technology: [
    'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1488590528505-98d2b5aba04b?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=800&h=450&fit=crop&auto=format&q=80',
  ],
  tunisia: [
    'https://images.unsplash.com/photo-1539020140153-e479b8c22e70?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1548013146-72479768bada?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1565967511849-76a60a516170?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1570939274717-7eda259b50ed?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1489749798305-4fea3ae63d43?w=800&h=450&fit=crop&auto=format&q=80',
  ],
  sports: [
    'https://images.unsplash.com/photo-1579952363873-27f3bade9f55?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=800&h=450&fit=crop&auto=format&q=80',
  ],
  politics: [
    'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1541872703-74c5e44368f9?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1555848962-6e79363ec58f?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1575320181282-9afab399332c?w=800&h=450&fit=crop&auto=format&q=80',
  ],
  business: [
    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=800&h=450&fit=crop&auto=format&q=80',
  ],
  health: [
    'https://images.unsplash.com/photo-1505751172876-fa1923c5c528?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1532938911079-1b06ac7ceec7?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=800&h=450&fit=crop&auto=format&q=80',
  ],
  world: [
    'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1495020689067-958852a7765e?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1526470608268-f674ce90ebd4?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&h=450&fit=crop&auto=format&q=80',
    'https://images.unsplash.com/photo-1523995462485-3d171b5c8fa9?w=800&h=450&fit=crop&auto=format&q=80',
  ],
};

const ALL_FALLBACKS = [
  ...CATEGORY_IMAGE_POOLS.world,
  ...CATEGORY_IMAGE_POOLS.technology,
  ...CATEGORY_IMAGE_POOLS.business,
  ...CATEGORY_IMAGE_POOLS.tunisia,
];

function hashString(str) {
  let hash = 2166136261;
  const input = String(str || '');
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

function isSafeImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function pickPool(article) {
  const category = String(article?.category || '').toLowerCase();
  const region = String(article?.region || '').toLowerCase();
  const title = String(article?.title || '').toLowerCase();

  if (category.includes('tech') || title.includes('ai ') || title.includes('gpu') || title.includes('apple')) {
    return CATEGORY_IMAGE_POOLS.technology;
  }
  if (
    category.includes('sport') ||
    title.includes('البطولة') ||
    title.includes('مباريات') ||
    title.includes('football') ||
    title.includes('ligue') ||
    title.includes('match')
  ) {
    return CATEGORY_IMAGE_POOLS.sports;
  }
  if (
    category.includes('health') ||
    category.includes('wellness') ||
    title.includes('صحة') ||
    title.includes('santé')
  ) {
    return CATEGORY_IMAGE_POOLS.health;
  }
  if (
    category.includes('business') ||
    category.includes('finance') ||
    category.includes('econom') ||
    title.includes('اقتصاد') ||
    title.includes('banque') ||
    title.includes('market')
  ) {
    return CATEGORY_IMAGE_POOLS.business;
  }
  if (
    category.includes('politic') ||
    title.includes('présiden') ||
    title.includes('رئيس') ||
    title.includes('وزير') ||
    title.includes('برلمان') ||
    title.includes('gouvernement')
  ) {
    return CATEGORY_IMAGE_POOLS.politics;
  }
  if (region === 'tunisia' || category.includes('tunisia')) {
    return CATEGORY_IMAGE_POOLS.tunisia;
  }
  if (region === 'world' || category.includes('world') || category.includes('news')) {
    return CATEGORY_IMAGE_POOLS.world;
  }
  return ALL_FALLBACKS;
}

export function getFallbackArticleImage(article) {
  const pool = pickPool(article);
  const key = article?.storyId || article?.id || article?._id || article?.title || 'neopress';
  const index = hashString(key) % pool.length;
  return pool[index];
}

export function getRealArticleImage(article) {
  const candidate = article?.image || article?.imageUrl || article?.thumbnail;
  if (isSafeImageUrl(candidate)) {
    return candidate;
  }
  return null;
}

export function getArticleImage(article) {
  const real = getRealArticleImage(article);
  if (real) {
    return real;
  }
  return getFallbackArticleImage(article);
}

export function isValidHttpUrl(url) {
  return isSafeImageUrl(url);
}
