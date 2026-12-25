import React, { useEffect, useState, useCallback } from 'react';
import {
  X,
  Pin,
  EyeOff,
  Eye,
  RefreshCw,
  ExternalLink,
  Unlink,
  CheckCircle2,
  AlertCircle,
  Image as ImageIcon,
  Languages,
  FileText,
  Layers
} from 'lucide-react';
import { adminService } from '../services/api';

const CATEGORIES = ['news', 'politics', 'economy', 'tech', 'sport', 'health'];
const REGIONS = ['tunisia', 'world'];
const LANGS = ['en', 'fr', 'ar'];
const LANG_NAMES = { en: 'English', fr: 'French', ar: 'Arabic' };

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

const isSafeHttpUrl = (value) => {
  try {
    const parsed = new URL(String(value || '').trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const StoryInspectorDrawer = ({ storyId, onClose, onUpdated }) => {
  const [tab, setTab] = useState('details');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [story, setStory] = useState(null);
  const [feedItems, setFeedItems] = useState([]);
  const [translations, setTranslations] = useState({});

  // Details form
  const [form, setForm] = useState({
    title: '',
    region: 'tunisia',
    category: 'news',
    imageUrl: '',
    editorialNote: '',
    pinned: false,
    hidden: false
  });
  const [savingDetails, setSavingDetails] = useState(false);

  // Translation drafts
  const [trDrafts, setTrDrafts] = useState({
    en: { title: '', excerpt: '' },
    fr: { title: '', excerpt: '' },
    ar: { title: '', excerpt: '' }
  });
  const [savingLang, setSavingLang] = useState(null);
  const [retranslatingLang, setRetranslatingLang] = useState(null);
  const [unlinkingId, setUnlinkingId] = useState(null);

  const loadDetail = useCallback(async () => {
    if (!storyId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.getStoryDetail(storyId);
      setStory(data.story);
      setFeedItems(data.feedItems);
      setTranslations(data.translations);
      setForm({
        title: data.story.title || '',
        region: data.story.region || 'tunisia',
        category: data.story.effectiveCategory || data.story.category || 'news',
        imageUrl: data.story.imageUrl || '',
        editorialNote: data.story.editorialNote || '',
        pinned: Boolean(data.story.pinned),
        hidden: Boolean(data.story.hidden)
      });
      setTrDrafts({
        en: {
          title: data.translations?.en?.title || '',
          excerpt: data.translations?.en?.excerpt || ''
        },
        fr: {
          title: data.translations?.fr?.title || '',
          excerpt: data.translations?.fr?.excerpt || ''
        },
        ar: {
          title: data.translations?.ar?.title || '',
          excerpt: data.translations?.ar?.excerpt || ''
        }
      });
    } catch (err) {
      setError(err.message || 'Failed to load story details');
    } finally {
      setLoading(false);
    }
  }, [storyId]);

  useEffect(() => {
    setTab('details');
    setNotice(null);
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setSavingDetails(true);
    setNotice(null);
    try {
      const updated = await adminService.updateStory(storyId, {
        title: form.title.trim(),
        region: form.region,
        category: form.category,
        imageUrl: form.imageUrl.trim() || null,
        editorialNote: form.editorialNote.trim() || null,
        pinned: form.pinned,
        hidden: form.hidden
      });
      setStory((prev) => ({ ...prev, ...updated }));
      setNotice({ type: 'success', text: 'Story details saved.' });
      if (onUpdated) onUpdated();
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not save story.' });
    } finally {
      setSavingDetails(false);
    }
  };

  const handleSaveTranslation = async (lang) => {
    const draft = trDrafts[lang];
    if (!draft?.title?.trim()) {
      setNotice({ type: 'error', text: `Enter a ${LANG_NAMES[lang]} headline before saving.` });
      return;
    }
    setSavingLang(lang);
    setNotice(null);
    try {
      const saved = await adminService.updateStoryTranslation(storyId, lang, {
        title: draft.title.trim(),
        excerpt: (draft.excerpt || '').trim()
      });
      setTranslations((prev) => ({ ...prev, [lang]: saved }));
      setNotice({ type: 'success', text: `${LANG_NAMES[lang]} translation saved manually.` });
      if (onUpdated) onUpdated();
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Failed to save translation.' });
    } finally {
      setSavingLang(null);
    }
  };

  const handleRetranslate = async (lang) => {
    setRetranslatingLang(lang);
    setNotice(null);
    try {
      const refreshed = await adminService.retranslateStory(storyId, lang);
      setTranslations((prev) => ({ ...prev, [lang]: refreshed }));
      setTrDrafts((prev) => ({
        ...prev,
        [lang]: {
          title: refreshed?.title || '',
          excerpt: refreshed?.excerpt || ''
        }
      }));
      setNotice({ type: 'success', text: `${LANG_NAMES[lang]} translation refreshed.` });
      if (onUpdated) onUpdated();
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not re-translate story.' });
    } finally {
      setRetranslatingLang(null);
    }
  };

  const handleUnlinkItem = async (itemId) => {
    setUnlinkingId(itemId);
    setNotice(null);
    try {
      const res = await adminService.unlinkFeedItem(storyId, itemId);
      setFeedItems((prev) => prev.filter((fi) => fi.id !== itemId));
      setStory((prev) =>
        prev
          ? {
              ...prev,
              itemCount: res.itemCount,
              sourceCount: res.sourceCount
            }
          : prev
      );
      setNotice({ type: 'success', text: 'Source item unlinked from this story cluster.' });
      if (onUpdated) onUpdated();
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not unlink item.' });
    } finally {
      setUnlinkingId(null);
    }
  };

  const previewUrl = isSafeHttpUrl(form.imageUrl) ? form.imageUrl.trim() : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Story Inspector"
        className="relative w-full max-w-2xl h-full bg-paper dark:bg-ink-obsidian border-l border-paper-line dark:border-ink-rule flex flex-col shadow-2xl"
      >
        {/* Top bar */}
        <div className="px-6 py-4 border-b border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-ink-muted dark:text-[#9E988E]">
              Story inspector
            </p>
            <h2
              dir={story?.language === 'ar' ? 'rtl' : 'ltr'}
              className={`font-display text-lg font-semibold text-ink dark:text-[#F2EFE9] line-clamp-1 mt-0.5 ${
                story?.language === 'ar' ? 'font-arabic' : ''
              }`}
            >
              {loading ? 'Loading...' : story?.title || 'Story'}
            </h2>
            {story && (
              <p className="text-[11px] text-ink-muted dark:text-[#9E988E] mt-0.5 tabular-nums">
                {cap(story.region)} · {story.language.toUpperCase()} · {story.sourceCount} {story.sourceCount === 1 ? 'source' : 'sources'} · {story.itemCount} items · Updated {formatDateTime(story.lastUpdatedAt)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="p-1.5 text-ink-muted hover:text-ink dark:hover:text-[#F2EFE9]"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 border-b border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal flex items-center gap-6 text-xs font-semibold">
          {[
            { id: 'details', label: 'Details & Media', icon: FileText },
            { id: 'translations', label: 'Translations (EN/FR/AR)', icon: Languages },
            { id: 'sources', label: `Linked Sources (${feedItems.length})`, icon: Layers }
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`py-3 inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-lapis dark:border-lapis-dark text-ink dark:text-[#F2EFE9]'
                    : 'border-transparent text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9]'
                }`}
              >
                <Icon size={14} />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {notice && (
            <div
              role="status"
              className={`flex items-center justify-between px-4 py-2.5 text-xs border rounded-sm ${
                notice.type === 'success'
                  ? 'border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9]'
                  : 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200'
              }`}
            >
              <span className="flex items-center gap-2">
                {notice.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                {notice.text}
              </span>
              <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
                <X size={13} />
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-ink-muted dark:text-[#9E988E]">
              Loading story details...
            </div>
          ) : error ? (
            <div className="p-6 text-center text-sm text-red-700 dark:text-red-300">{error}</div>
          ) : tab === 'details' ? (
            <form onSubmit={handleSaveDetails} className="space-y-5">
              {/* Visibility & Pin controls */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, pinned: !f.pinned, hidden: f.pinned ? f.hidden : false }))}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold border rounded-sm transition-colors ${
                    form.pinned
                      ? 'border-lapis dark:border-lapis-dark bg-lapis/10 dark:bg-lapis-dark/15 text-lapis dark:text-lapis-dark'
                      : 'border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink-soft dark:text-[#C8C2B8]'
                  }`}
                >
                  <Pin size={14} className={form.pinned ? 'fill-current' : ''} />
                  {form.pinned ? 'Pinned to Front Page' : 'Pin to Front Page'}
                </button>

                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, hidden: !f.hidden, pinned: !f.hidden ? false : f.pinned }))}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold border rounded-sm transition-colors ${
                    form.hidden
                      ? 'border-amber-600 dark:border-amber-400 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                      : 'border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink-soft dark:text-[#C8C2B8]'
                  }`}
                >
                  {form.hidden ? <Eye size={14} /> : <EyeOff size={14} />}
                  {form.hidden ? 'Hidden (Click to Restore)' : 'Hide from Site'}
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft dark:text-[#C8C2B8] mb-1.5">
                  Original Headline
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={300}
                  dir={story?.language === 'ar' ? 'rtl' : 'ltr'}
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className={`w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9] focus:outline-none focus:ring-2 focus:ring-lapis dark:focus:ring-lapis-dark ${
                    story?.language === 'ar' ? 'font-arabic' : ''
                  }`}
                />
                <p className="text-[11px] text-ink-muted dark:text-[#9E988E] mt-1">
                  Editing the headline clears cached auto-translations so they stay accurate.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft dark:text-[#C8C2B8] mb-1.5">
                    Region
                  </label>
                  <select
                    value={form.region}
                    onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9]"
                  >
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>{cap(r)}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft dark:text-[#C8C2B8] mb-1.5">
                    Desk
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{cap(c)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft dark:text-[#C8C2B8]">
                    Cover Image URL
                  </label>
                  {form.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, imageUrl: '' }))}
                      className="text-[11px] text-red-700 dark:text-red-400 hover:underline"
                    >
                      Clear image
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  value={form.imageUrl}
                  onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                  placeholder="https://example.com/photo.jpg"
                  className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9] focus:outline-none focus:ring-2 focus:ring-lapis dark:focus:ring-lapis-dark"
                />
                <div className="mt-2.5 border border-paper-line dark:border-ink-rule bg-paper-tint/50 dark:bg-ink-charcoal overflow-hidden h-44 flex items-center justify-center">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Story cover preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center text-ink-muted dark:text-[#8E887E]">
                      <ImageIcon size={22} className="mx-auto mb-1" />
                      <p className="text-xs">No cover photo set</p>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft dark:text-[#C8C2B8] mb-1.5">
                  Internal Editorial Note
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.editorialNote}
                  onChange={(e) => setForm((f) => ({ ...f, editorialNote: e.target.value }))}
                  placeholder="Optional note visible only to admins..."
                  className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9]"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingDetails}
                  className="px-5 py-2 text-xs font-semibold rounded-sm bg-lapis text-white dark:bg-lapis-dark dark:text-ink-obsidian hover:bg-lapis-hover disabled:opacity-55"
                >
                  {savingDetails ? 'Saving...' : 'Save Story Changes'}
                </button>
              </div>
            </form>
          ) : tab === 'translations' ? (
            <div className="space-y-5">
              {LANGS.map((lang) => {
                const isNative = story?.language === lang;
                const tr = translations?.[lang];
                const isRtl = lang === 'ar';
                return (
                  <div
                    key={lang}
                    className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-ink dark:text-[#F2EFE9]">
                          {LANG_NAMES[lang]}
                        </span>
                        <span className="text-[10px] uppercase tracking-[0.08em] text-ink-muted dark:text-[#9E988E]">
                          {isNative
                            ? 'Native Source'
                            : tr
                              ? tr.provider === 'manual'
                                ? 'Manual Edit'
                                : 'Cached Auto'
                              : 'Missing'}
                        </span>
                      </div>
                      {!isNative && (
                        <button
                          type="button"
                          disabled={retranslatingLang === lang}
                          onClick={() => handleRetranslate(lang)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-lapis dark:text-lapis-dark hover:underline disabled:opacity-50"
                        >
                          <RefreshCw size={12} className={retranslatingLang === lang ? 'animate-spin' : ''} />
                          {retranslatingLang === lang ? 'Translating...' : 'Re-translate'}
                        </button>
                      )}
                    </div>

                    {isNative ? (
                      <p
                        dir={isRtl ? 'rtl' : 'ltr'}
                        className={`text-sm text-ink-soft dark:text-[#C8C2B8] ${isRtl ? 'font-arabic' : ''}`}
                      >
                        {story?.title}
                      </p>
                    ) : (
                      <>
                        <input
                          type="text"
                          dir={isRtl ? 'rtl' : 'ltr'}
                          value={trDrafts[lang]?.title || ''}
                          onChange={(e) =>
                            setTrDrafts((prev) => ({
                              ...prev,
                              [lang]: { ...prev[lang], title: e.target.value }
                            }))
                          }
                          placeholder={`${LANG_NAMES[lang]} headline...`}
                          className={`w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] ${
                            isRtl ? 'font-arabic' : ''
                          }`}
                        />
                        <textarea
                          rows={2}
                          dir={isRtl ? 'rtl' : 'ltr'}
                          value={trDrafts[lang]?.excerpt || ''}
                          onChange={(e) =>
                            setTrDrafts((prev) => ({
                              ...prev,
                              [lang]: { ...prev[lang], excerpt: e.target.value }
                            }))
                          }
                          placeholder={`${LANG_NAMES[lang]} excerpt (optional)...`}
                          className={`w-full px-3 py-2 text-xs rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] ${
                            isRtl ? 'font-arabic' : ''
                          }`}
                        />
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-ink-muted dark:text-[#8E887E] tabular-nums">
                            {tr?.updatedAt ? `Updated ${formatDateTime(tr.updatedAt)}` : 'Not cached yet'}
                          </span>
                          <button
                            type="button"
                            disabled={savingLang === lang}
                            onClick={() => handleSaveTranslation(lang)}
                            className="px-3 py-1.5 text-[11px] font-semibold rounded-sm bg-ink dark:bg-[#E8E4DC] text-paper dark:text-ink-obsidian disabled:opacity-50"
                          >
                            {savingLang === lang ? 'Saving...' : 'Save Translation'}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-ink-muted dark:text-[#9E988E]">
                Unlink any RSS article that was mistakenly clustered into this story. Cluster counts recalculate automatically.
              </p>
              {feedItems.length === 0 ? (
                <div className="py-10 text-center text-sm text-ink-muted dark:text-[#9E988E]">
                  No feed items are currently linked to this story.
                </div>
              ) : (
                feedItems.map((fi) => {
                  const isRtl = fi.language === 'ar';
                  const safeUrl = isSafeHttpUrl(fi.url) ? fi.url : null;
                  return (
                    <div
                      key={fi.id}
                      className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-lapis dark:text-lapis-dark">
                            {fi.sourceName} · {fi.language?.toUpperCase()} · {formatDateTime(fi.publishedAt)}
                          </p>
                          <p
                            dir={isRtl ? 'rtl' : 'ltr'}
                            className={`text-sm font-medium text-ink dark:text-[#F2EFE9] mt-0.5 ${
                              isRtl ? 'font-arabic' : ''
                            }`}
                          >
                            {fi.title}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Open original article"
                              className="p-1.5 text-ink-muted hover:text-lapis dark:hover:text-lapis-dark"
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={unlinkingId === fi.id}
                            onClick={() => handleUnlinkItem(fi.id)}
                            title="Unlink from story"
                            aria-label="Unlink from story"
                            className="p-1.5 text-ink-muted hover:text-red-600 dark:hover:text-red-400 disabled:opacity-40"
                          >
                            <Unlink size={14} />
                          </button>
                        </div>
                      </div>
                      {fi.snippet && (
                        <p
                          dir={isRtl ? 'rtl' : 'ltr'}
                          className={`text-xs text-ink-soft dark:text-[#B8B2A8] line-clamp-3 ${
                            isRtl ? 'font-arabic' : ''
                          }`}
                        >
                          {fi.snippet}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};

export default StoryInspectorDrawer;
