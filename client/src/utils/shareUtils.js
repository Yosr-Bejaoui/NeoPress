const SAVED_KEY = 'savedArticles';
const PREFS_KEY = 'neopressPrefs';

export function normalizeArticleId(article) {
  return (article?._id && (article._id.$oid || article._id)) || article?.id || null;
}

export function readSavedArticleIds() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function writeSavedArticleIds(ids) {
  try {
    const unique = [...new Set((ids || []).filter(Boolean))];
    localStorage.setItem(SAVED_KEY, JSON.stringify(unique));
    return unique;
  } catch {
    return ids || [];
  }
}

export function toggleSavedArticleId(articleId) {
  if (!articleId) return { saved: false, ids: readSavedArticleIds() };
  const current = readSavedArticleIds();
  const exists = current.includes(articleId);
  const next = exists ? current.filter((id) => id !== articleId) : [articleId, ...current];
  writeSavedArticleIds(next);
  return { saved: !exists, ids: next };
}

export function readUserPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function writeUserPrefs(patch) {
  try {
    const current = readUserPrefs();
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoryShareUrl(article, lang) {
  const id = normalizeArticleId(article);
  const base = `${window.location.origin}${window.location.pathname}`;
  if (!id) return base;
  const params = new URLSearchParams();
  params.set('story', String(id));
  if (lang && ['ar', 'fr', 'en'].includes(String(lang).toLowerCase())) {
    params.set('lang', String(lang).toLowerCase());
  }
  return `${base}?${params.toString()}`;
}

export async function copyTextToClipboard(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy copy
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.className = 'fixed -top-96 opacity-0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function formatRelativeTime(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  const ts = date.getTime();
  if (!Number.isFinite(ts)) return '';
  const diffMs = Date.now() - ts;
  if (diffMs < 0) return 'Just now';
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

export function isArabicText(text, language) {
  if (language === 'ar') return true;
  if (!text) return false;
  return /[\u0600-\u06FF]/.test(String(text).slice(0, 80));
}
