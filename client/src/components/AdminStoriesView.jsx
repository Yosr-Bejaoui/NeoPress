import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  SlidersHorizontal,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Pin,
  EyeOff,
  Eye,
  ImageOff
} from 'lucide-react';
import { adminService } from '../services/api';
import StoryInspectorDrawer from './StoryInspectorDrawer';

const CATEGORIES = ['news', 'politics', 'economy', 'tech', 'sport', 'health'];
const REGIONS = ['tunisia', 'world'];
const LANGUAGES = ['en', 'fr', 'ar'];

const formatDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

const AdminStoriesView = ({ initialFilter = null, onConsumeFilter }) => {
  const [stories, setStories] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [region, setRegion] = useState('all');
  const [category, setCategory] = useState('all');
  const [language, setLanguage] = useState('all');
  const [status, setStatus] = useState('all');
  const [image, setImage] = useState('all');
  const [multiSource, setMultiSource] = useState(false);
  const [page, setPage] = useState(1);

  // Selection & bulk actions
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Inspector & single delete modal
  const [inspectStoryId, setInspectStoryId] = useState(null);
  const [deletingStory, setDeletingStory] = useState(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Apply deep-linked filter from Overview
  useEffect(() => {
    if (!initialFilter) return;
    if (initialFilter.status) setStatus(initialFilter.status);
    if (initialFilter.image) setImage(initialFilter.image);
    if (initialFilter.category) setCategory(initialFilter.category);
    if (initialFilter.region) setRegion(initialFilter.region);
    if (initialFilter.inspectId) setInspectStoryId(initialFilter.inspectId);
    setPage(1);
    if (onConsumeFilter) onConsumeFilter();
  }, [initialFilter, onConsumeFilter]);

  const loadStories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.getStories({
        page,
        limit: 25,
        q: appliedQuery || undefined,
        region,
        category,
        language,
        status,
        image,
        multiSource
      });
      setStories(data.stories);
      setPagination(data.pagination);
      setSelectedIds([]);
    } catch (err) {
      setError(err.message || 'Failed to load stories');
    } finally {
      setLoading(false);
    }
  }, [page, appliedQuery, region, category, language, status, image, multiSource]);

  useEffect(() => {
    loadStories();
  }, [loadStories]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setAppliedQuery(searchInput.trim());
  };

  const resetFilters = () => {
    setSearchInput('');
    setAppliedQuery('');
    setRegion('all');
    setCategory('all');
    setLanguage('all');
    setStatus('all');
    setImage('all');
    setMultiSource(false);
    setPage(1);
  };

  const allSelectedOnPage =
    stories.length > 0 && stories.every((s) => selectedIds.includes(s.id));

  const toggleSelectAll = () => {
    if (allSelectedOnPage) {
      setSelectedIds([]);
    } else {
      setSelectedIds(stories.map((s) => s.id));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleQuickPatch = async (story, patch, messageText) => {
    setNotice(null);
    try {
      await adminService.updateStory(story.id, patch);
      setStories((prev) =>
        prev.map((s) => (s.id === story.id ? { ...s, ...patch } : s))
      );
      setNotice({ type: 'success', text: messageText });
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not update story.' });
    }
  };

  const handleBulkAction = async (action, value) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setNotice(null);
    try {
      await adminService.bulkUpdateStories(selectedIds, action, value);
      setNotice({
        type: 'success',
        text: `Applied "${action}" to ${selectedIds.length} ${selectedIds.length === 1 ? 'story' : 'stories'}.`
      });
      setBulkDeleteOpen(false);
      await loadStories();
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Bulk action failed.' });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingStory) return;
    setConfirmingDelete(true);
    setNotice(null);
    try {
      await adminService.deleteStory(deletingStory.id);
      setDeletingStory(null);
      setNotice({ type: 'success', text: 'Story deleted from the live edition.' });
      await loadStories();
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Failed to delete story.' });
    } finally {
      setConfirmingDelete(false);
    }
  };

  const hasActiveFilters =
    appliedQuery ||
    region !== 'all' ||
    category !== 'all' ||
    language !== 'all' ||
    status !== 'all' ||
    image !== 'all' ||
    multiSource;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-paper-line dark:border-ink-rule">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-ink dark:text-[#F2EFE9]">
            Live stories
          </h1>
          <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mt-1 tabular-nums">
            {pagination.total.toLocaleString()} matching stories · Click any headline to inspect media, translations, and linked sources
          </p>
        </div>

        <button
          type="button"
          onClick={loadStories}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9] hover:border-lapis dark:hover:border-lapis-dark transition-colors self-start sm:self-auto"
        >
          <RefreshCw size={14} strokeWidth={1.75} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between px-4 py-2.5 text-sm border rounded-sm ${
            notice.type === 'success'
              ? 'border-paper-line dark:border-ink-rule bg-paper-tint dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9]'
              : 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            <X size={15} />
          </button>
        </div>
      )}

      {/* Filter toolbar */}
      <div className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-4 space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted dark:text-[#8E887E]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search headlines..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] focus:outline-none focus:ring-2 focus:ring-lapis dark:focus:ring-lapis-dark"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold rounded-sm bg-lapis text-white dark:bg-lapis-dark dark:text-ink-obsidian hover:bg-lapis-hover transition-colors"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            aria-label="Filter by editorial status"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            className="px-2.5 py-1.5 rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
          >
            <option value="all">All Statuses</option>
            <option value="visible">Visible Only</option>
            <option value="pinned">Pinned Only</option>
            <option value="hidden">Hidden Only</option>
          </select>

          <select
            aria-label="Filter by photo"
            value={image}
            onChange={(e) => { setImage(e.target.value); setPage(1); }}
            className="px-2.5 py-1.5 rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
          >
            <option value="all">All Photos</option>
            <option value="with">Has Photo</option>
            <option value="missing">Missing Photo</option>
          </select>

          <select
            aria-label="Filter by region"
            value={region}
            onChange={(e) => { setRegion(e.target.value); setPage(1); }}
            className="px-2.5 py-1.5 rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
          >
            <option value="all">All Regions</option>
            {REGIONS.map((r) => (
              <option key={r} value={r}>{cap(r)}</option>
            ))}
          </select>

          <select
            aria-label="Filter by desk"
            value={category}
            onChange={(e) => { setCategory(e.target.value); setPage(1); }}
            className="px-2.5 py-1.5 rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
          >
            <option value="all">All Desks</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{cap(c)}</option>
            ))}
          </select>

          <select
            aria-label="Filter by source language"
            value={language}
            onChange={(e) => { setLanguage(e.target.value); setPage(1); }}
            className="px-2.5 py-1.5 rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
          >
            <option value="all">All Languages</option>
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>{l.toUpperCase()}</option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-ink-soft dark:text-[#C8C2B8] cursor-pointer select-none px-1">
            <input
              type="checkbox"
              checked={multiSource}
              onChange={(e) => { setMultiSource(e.target.checked); setPage(1); }}
              className="rounded-sm border-paper-line dark:border-ink-rule text-lapis focus:ring-lapis"
            />
            Multi-source
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-lapis dark:text-lapis-dark hover:underline font-medium ml-auto"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Bulk action bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-ink dark:bg-[#23221F] text-paper dark:text-[#F2EFE9] border border-ink dark:border-ink-rule">
          <span className="text-xs font-semibold tabular-nums">
            {selectedIds.length} {selectedIds.length === 1 ? 'story' : 'stories'} selected
          </span>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAction('pin')}
              className="px-2.5 py-1 border border-white/25 hover:bg-white/10 rounded-sm"
            >
              Pin
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAction('hide')}
              className="px-2.5 py-1 border border-white/25 hover:bg-white/10 rounded-sm"
            >
              Hide
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAction('restore')}
              className="px-2.5 py-1 border border-white/25 hover:bg-white/10 rounded-sm"
            >
              Restore
            </button>
            <select
              aria-label="Bulk move desk"
              defaultValue=""
              disabled={bulkBusy}
              onChange={(e) => {
                if (e.target.value) {
                  handleBulkAction('category', e.target.value);
                  e.target.value = '';
                }
              }}
              className="px-2 py-1 bg-transparent border border-white/25 rounded-sm text-paper"
            >
              <option value="" className="text-ink">Move Desk...</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c} className="text-ink">{cap(c)}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setBulkDeleteOpen(true)}
              className="px-2.5 py-1 bg-red-700 hover:bg-red-800 text-white rounded-sm font-semibold"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2 py-1 text-white/70 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="px-4 py-2.5 text-sm border border-red-300 dark:border-red-800 rounded-sm bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Stories table */}
      <div className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[880px]">
          <thead>
            <tr className="border-b border-paper-line dark:border-ink-rule text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted dark:text-[#9E988E]">
              <th className="py-3 pl-4 pr-2 w-10">
                <input
                  type="checkbox"
                  aria-label="Select all stories on page"
                  checked={allSelectedOnPage}
                  onChange={toggleSelectAll}
                  className="rounded-sm border-paper-line dark:border-ink-rule"
                />
              </th>
              <th className="py-3 px-3">Headline</th>
              <th className="py-3 px-3">Desk</th>
              <th className="py-3 px-3">State</th>
              <th className="py-3 px-3">Translations</th>
              <th className="py-3 px-3">Updated</th>
              <th className="py-3 px-4 text-right">Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-paper-line dark:divide-ink-rule text-sm">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-ink-muted dark:text-[#9E988E]">
                  Loading stories...
                </td>
              </tr>
            ) : stories.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-ink-muted dark:text-[#9E988E]">
                  No stories match your current filters.
                </td>
              </tr>
            ) : (
              stories.map((story) => {
                const isArabic = story.language === 'ar';
                const checked = selectedIds.includes(story.id);
                return (
                  <tr
                    key={story.id}
                    className={`transition-colors ${
                      story.hidden
                        ? 'opacity-65 bg-paper-tint/40 dark:bg-ink-obsidian/50'
                        : 'hover:bg-paper/60 dark:hover:bg-ink-obsidian/40'
                    }`}
                  >
                    <td className="py-3 pl-4 pr-2 align-top">
                      <input
                        type="checkbox"
                        aria-label={`Select ${story.title}`}
                        checked={checked}
                        onChange={() => toggleSelectOne(story.id)}
                        className="mt-1 rounded-sm border-paper-line dark:border-ink-rule"
                      />
                    </td>
                    <td className="py-3 px-3 max-w-[390px]">
                      <button
                        type="button"
                        onClick={() => setInspectStoryId(story.id)}
                        className="text-left group w-full"
                      >
                        <p
                          dir={isArabic ? 'rtl' : 'ltr'}
                          className={`font-medium text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark line-clamp-2 transition-colors ${
                            isArabic ? 'font-arabic text-right' : ''
                          }`}
                        >
                          {story.title}
                        </p>
                        <p className="text-[11px] text-ink-muted dark:text-[#9E988E] mt-0.5 tabular-nums flex items-center gap-1.5 flex-wrap">
                          <span>{cap(story.region)}</span>
                          <span>·</span>
                          <span>{story.language.toUpperCase()}</span>
                          <span>·</span>
                          <span>{story.sourceCount} {story.sourceCount === 1 ? 'outlet' : 'outlets'}</span>
                          {!story.hasImage && (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                              · <ImageOff size={11} /> No photo
                            </span>
                          )}
                        </p>
                      </button>
                    </td>
                    <td className="py-3 px-3 text-xs text-ink-soft dark:text-[#C8C2B8] whitespace-nowrap">
                      {cap(story.effectiveCategory || story.category)}
                    </td>
                    <td className="py-3 px-3 text-xs whitespace-nowrap">
                      {story.hidden ? (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">Hidden</span>
                      ) : story.pinned ? (
                        <span className="text-lapis dark:text-lapis-dark font-semibold inline-flex items-center gap-1">
                          <Pin size={11} className="fill-current" /> Pinned
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">Live</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[11px] tracking-[0.06em] whitespace-nowrap">
                      {['en', 'fr', 'ar'].map((lang, idx) => (
                        <span key={lang}>
                          {idx > 0 && <span className="text-paper-line dark:text-ink-rule mx-1">·</span>}
                          <span
                            className={
                              story.translations?.[lang]
                                ? 'font-semibold text-lapis dark:text-lapis-dark'
                                : 'text-ink-muted/45 dark:text-[#5E5950]'
                            }
                          >
                            {lang.toUpperCase()}
                          </span>
                        </span>
                      ))}
                    </td>
                    <td className="py-3 px-3 text-xs text-ink-muted dark:text-[#9E988E] tabular-nums whitespace-nowrap">
                      {formatDate(story.lastUpdatedAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickPatch(
                              story,
                              { pinned: !story.pinned, ...(story.pinned ? {} : { hidden: false }) },
                              story.pinned ? 'Story unpinned.' : 'Story pinned to front page.'
                            )
                          }
                          title={story.pinned ? 'Unpin story' : 'Pin to front page'}
                          aria-label={story.pinned ? 'Unpin story' : 'Pin to front page'}
                          className={`p-1.5 transition-colors ${
                            story.pinned
                              ? 'text-lapis dark:text-lapis-dark'
                              : 'text-ink-muted hover:text-lapis dark:hover:text-lapis-dark'
                          }`}
                        >
                          <Pin size={14} className={story.pinned ? 'fill-current' : ''} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickPatch(
                              story,
                              { hidden: !story.hidden, ...(story.hidden ? {} : { pinned: false }) },
                              story.hidden ? 'Story restored to live site.' : 'Story hidden from live site.'
                            )
                          }
                          title={story.hidden ? 'Restore story' : 'Hide story'}
                          aria-label={story.hidden ? 'Restore story' : 'Hide story'}
                          className={`p-1.5 transition-colors ${
                            story.hidden
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-ink-muted hover:text-ink dark:hover:text-[#F2EFE9]'
                          }`}
                        >
                          {story.hidden ? <Eye size={15} /> : <EyeOff size={14} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectStoryId(story.id)}
                          title="Inspect story, media, translations & sources"
                          aria-label={`Inspect ${story.title}`}
                          className="p-1.5 text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark transition-colors"
                        >
                          <SlidersHorizontal size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingStory(story)}
                          title="Delete story"
                          aria-label={`Delete ${story.title}`}
                          className="p-1.5 text-ink-muted hover:text-red-600 dark:hover:text-red-400 transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-ink-soft dark:text-[#C8C2B8]">
          <span className="tabular-nums">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal disabled:opacity-45"
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal disabled:opacity-45"
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Story Inspector Drawer */}
      {inspectStoryId && (
        <StoryInspectorDrawer
          storyId={inspectStoryId}
          onClose={() => setInspectStoryId(null)}
          onUpdated={loadStories}
        />
      )}

      {/* Single delete modal */}
      {deletingStory && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule rounded-sm p-6"
          >
            <h2 className="font-display text-xl font-semibold text-ink dark:text-[#F2EFE9] mb-2">
              Delete this story permanently?
            </h2>
            <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mb-3 line-clamp-3">
              {deletingStory.title}
            </p>
            <p className="text-xs text-ink-muted dark:text-[#9E988E] mb-6">
              Tip: If you only want to remove it from the front page temporarily, use <strong>Hide</strong> instead.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingStory(null)}
                className="px-4 py-2 text-xs font-semibold rounded-sm border border-paper-line dark:border-ink-rule text-ink-soft dark:text-[#C8C2B8]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmingDelete}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold rounded-sm bg-red-700 hover:bg-red-800 text-white disabled:opacity-55"
              >
                {confirmingDelete ? 'Deleting...' : 'Delete Story'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk delete confirm modal */}
      {bulkDeleteOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule rounded-sm p-6"
          >
            <h2 className="font-display text-xl font-semibold text-ink dark:text-[#F2EFE9] mb-2">
              Delete {selectedIds.length} selected stories?
            </h2>
            <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mb-6">
              This removes the selected story clusters and their cached translations. Underlying RSS feed items will be unlinked.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-sm border border-paper-line dark:border-ink-rule text-ink-soft dark:text-[#C8C2B8]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkAction('delete')}
                className="px-4 py-2 text-xs font-semibold rounded-sm bg-red-700 hover:bg-red-800 text-white disabled:opacity-55"
              >
                {bulkBusy ? 'Deleting...' : `Delete ${selectedIds.length} Stories`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminStoriesView;
