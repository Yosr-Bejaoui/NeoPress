import React, { useEffect, useState, useCallback } from 'react';
import {
  RefreshCw,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  X,
  Plus,
  Pencil,
  Trash2,
  Search
} from 'lucide-react';
import { adminService } from '../services/api';

const CATEGORIES = ['news', 'politics', 'economy', 'tech', 'sport', 'health'];
const LANGUAGES = ['en', 'fr', 'ar'];
const REGIONS = ['tunisia', 'world'];
const SOURCE_TYPES = ['outlet', 'agency', 'official'];

const EMPTY_FORM = {
  name: '',
  url: '',
  rssUrl: '',
  language: 'fr',
  region: 'tunisia',
  category: 'news',
  sourceType: 'outlet',
  active: true,
  summaryAllowed: false,
  healthTrusted: false
};

const formatDateTime = (iso) => {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const isSafeHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const AdminSourcesView = ({ initialFilter = null, onConsumeFilter }) => {
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSource, setEditingSource] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingSource, setDeletingSource] = useState(null);

  useEffect(() => {
    if (!initialFilter) return;
    if (initialFilter.health) setHealthFilter(initialFilter.health);
    if (initialFilter.region) setRegionFilter(initialFilter.region);
    if (typeof initialFilter.query === 'string') setQuery(initialFilter.query);
    if (onConsumeFilter) onConsumeFilter();
  }, [initialFilter, onConsumeFilter]);

  const loadSources = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminService.getSources();
      setSources(list);
    } catch (err) {
      setError(err.message || 'Failed to load RSS sources');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSources();
  }, [loadSources]);

  const handleToggle = async (source, field) => {
    setBusyId(`${source.id}:${field}`);
    setNotice(null);
    try {
      const updated = await adminService.updateSource(source.id, {
        [field]: !source[field]
      });
      setSources((prev) =>
        prev.map((s) => (s.id === source.id ? { ...s, ...updated } : s))
      );
      setNotice({ type: 'success', text: `Updated ${source.name}.` });
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Failed to update source.' });
    } finally {
      setBusyId(null);
    }
  };

  const openCreateModal = () => {
    setEditingSource(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (src) => {
    setEditingSource(src);
    setForm({
      name: src.name || '',
      url: src.url || '',
      rssUrl: src.rssUrl || '',
      language: src.language || 'fr',
      region: src.region || 'tunisia',
      category: src.category || 'news',
      sourceType: src.sourceType || 'outlet',
      active: Boolean(src.active),
      summaryAllowed: Boolean(src.summaryAllowed),
      healthTrusted: Boolean(src.healthTrusted)
    });
    setModalOpen(true);
  };

  const handleSaveSource = async (e) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      if (editingSource) {
        const updated = await adminService.updateSource(editingSource.id, form);
        setSources((prev) =>
          prev.map((s) => (s.id === editingSource.id ? { ...s, ...updated } : s))
        );
        setNotice({ type: 'success', text: `Saved changes to ${form.name}.` });
      } else {
        const created = await adminService.createSource(form);
        setSources((prev) => [created, ...prev]);
        setNotice({ type: 'success', text: `Added new RSS source: ${form.name}.` });
      }
      setModalOpen(false);
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not save source.' });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingSource) return;
    setBusyId(deletingSource.id);
    setNotice(null);
    try {
      await adminService.deleteSource(deletingSource.id);
      setSources((prev) => prev.filter((s) => s.id !== deletingSource.id));
      setNotice({ type: 'success', text: `Removed source ${deletingSource.name}.` });
      setDeletingSource(null);
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Failed to delete source.' });
      setDeletingSource(null);
    } finally {
      setBusyId(null);
    }
  };

  const filtered = sources.filter((s) => {
    if (regionFilter !== 'all' && s.region !== regionFilter) return false;
    const hasError = s.lastStatus === 'error' || s.consecutiveFailures > 0;
    if (healthFilter === 'error' && !hasError) return false;
    if (healthFilter === 'ok' && hasError) return false;
    if (healthFilter === 'paused' && s.active) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.rssUrl || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeCount = sources.filter((s) => s.active).length;
  const errorCount = sources.filter((s) => s.lastStatus === 'error' || s.consecutiveFailures > 0).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-paper-line dark:border-ink-rule">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-ink dark:text-[#F2EFE9]">
            RSS sources
          </h1>
          <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mt-1 tabular-nums">
            {activeCount} active of {sources.length} total
            {errorCount > 0 ? ` · ${errorCount} reporting fetch errors` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadSources}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9]"
          >
            <RefreshCw size={14} strokeWidth={1.75} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-sm bg-lapis text-white dark:bg-lapis-dark dark:text-ink-obsidian hover:bg-lapis-hover transition-colors"
          >
            <Plus size={14} strokeWidth={2} />
            Add Source
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted dark:text-[#8E887E]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by outlet name or RSS URL..."
            className="w-full pl-9 pr-3 py-1.5 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
          />
        </div>
        <select
          aria-label="Filter sources by region"
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
          className="px-3 py-1.5 text-xs rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
        >
          <option value="all">All Regions</option>
          <option value="tunisia">Tunisia</option>
          <option value="world">World</option>
        </select>
        <select
          aria-label="Filter sources by health"
          value={healthFilter}
          onChange={(e) => setHealthFilter(e.target.value)}
          className="px-3 py-1.5 text-xs rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
        >
          <option value="all">All Statuses</option>
          <option value="ok">Healthy</option>
          <option value="error">Errors Only</option>
          <option value="paused">Paused</option>
        </select>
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

      {error && (
        <div className="px-4 py-2.5 text-sm border border-red-300 dark:border-red-800 rounded-sm bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      <div className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[880px]">
          <thead>
            <tr className="border-b border-paper-line dark:border-ink-rule text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted dark:text-[#9E988E]">
              <th className="py-3 px-4">Outlet</th>
              <th className="py-3 px-3">Desk</th>
              <th className="py-3 px-3">Health</th>
              <th className="py-3 px-3 text-right">Items</th>
              <th className="py-3 px-3">Last Fetch</th>
              <th className="py-3 px-3 text-center">Active</th>
              <th className="py-3 px-3 text-center">Summaries</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-paper-line dark:divide-ink-rule text-sm">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-ink-muted dark:text-[#9E988E]">
                  Loading sources...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-ink-muted dark:text-[#9E988E]">
                  No RSS sources match your filters.
                </td>
              </tr>
            ) : (
              filtered.map((src) => {
                const hasError = src.lastStatus === 'error' || src.consecutiveFailures > 0;
                const safeSiteUrl = isSafeHttpUrl(src.url) ? src.url : null;
                return (
                  <tr key={src.id} className="hover:bg-paper/60 dark:hover:bg-ink-obsidian/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink dark:text-[#F2EFE9]">{src.name}</span>
                        {safeSiteUrl && (
                          <a
                            href={safeSiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${src.name}`}
                            className="text-ink-muted hover:text-lapis dark:hover:text-lapis-dark"
                          >
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                      <p className="text-[11px] text-ink-muted dark:text-[#9E988E] mt-0.5">
                        {src.sourceType} · {src.language.toUpperCase()}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-ink-soft dark:text-[#C8C2B8]">
                      {src.region === 'tunisia' ? 'Tunisia' : 'World'} · {src.category}
                    </td>
                    <td className="py-3.5 px-3">
                      {hasError ? (
                        <div className="flex items-start gap-1.5 text-amber-700 dark:text-amber-400">
                          <AlertCircle size={14} className="shrink-0 mt-0.5" />
                          <div className="text-xs leading-snug">
                            <span className="font-medium">
                              {src.consecutiveFailures || 1} {src.consecutiveFailures === 1 ? 'error' : 'errors'}
                            </span>
                            {src.lastError && (
                              <p className="text-[11px] text-ink-muted dark:text-[#9E988E] line-clamp-1 max-w-[180px]" title={src.lastError}>
                                {src.lastError}
                              </p>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 size={14} /> OK
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-right text-xs font-semibold tabular-nums text-ink dark:text-[#F2EFE9]">
                      {(src.itemCount || 0).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-ink-muted dark:text-[#9E988E] tabular-nums whitespace-nowrap">
                      {formatDateTime(src.lastFetchedAt)}
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <button
                        type="button"
                        disabled={busyId === `${src.id}:active`}
                        onClick={() => handleToggle(src, 'active')}
                        aria-label={`Toggle active status for ${src.name}`}
                        className={`px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] rounded-sm border transition-colors ${
                          src.active
                            ? 'border-lapis dark:border-lapis-dark text-lapis dark:text-lapis-dark bg-lapis/5 dark:bg-lapis-dark/10'
                            : 'border-paper-line dark:border-ink-rule text-ink-muted dark:text-[#8E887E]'
                        }`}
                      >
                        {src.active ? 'On' : 'Off'}
                      </button>
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <button
                        type="button"
                        disabled={busyId === `${src.id}:summaryAllowed`}
                        onClick={() => handleToggle(src, 'summaryAllowed')}
                        aria-label={`Toggle summary permission for ${src.name}`}
                        className={`px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] rounded-sm border transition-colors ${
                          src.summaryAllowed
                            ? 'border-ink dark:border-[#C8C2B8] text-ink dark:text-[#F2EFE9]'
                            : 'border-paper-line dark:border-ink-rule text-ink-muted dark:text-[#8E887E]'
                        }`}
                      >
                        {src.summaryAllowed ? 'Yes' : 'No'}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(src)}
                          aria-label={`Edit ${src.name}`}
                          className="p-1.5 text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingSource(src)}
                          aria-label={`Delete ${src.name}`}
                          className="p-1.5 text-ink-muted hover:text-red-600 dark:hover:text-red-400"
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

      {/* Add / Edit Source Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule rounded-sm p-6 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <h2 className="font-display text-xl font-semibold text-ink dark:text-[#F2EFE9]">
                {editingSource ? 'Edit RSS Source' : 'Add New RSS Source'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="text-ink-muted hover:text-ink dark:hover:text-[#F2EFE9]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveSource} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1">
                  Outlet Name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Mosaïque FM"
                  className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1">
                  Website URL
                </label>
                <input
                  type="url"
                  required
                  value={form.url}
                  onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
                  placeholder="https://example.com"
                  className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1">
                  RSS Feed URL
                </label>
                <input
                  type="url"
                  required
                  value={form.rssUrl}
                  onChange={(e) => setForm((f) => ({ ...f, rssUrl: e.target.value }))}
                  placeholder="https://example.com/feed.xml"
                  className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1">
                    Region
                  </label>
                  <select
                    value={form.region}
                    onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
                  >
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>{r === 'tunisia' ? 'Tunisia' : 'World'}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1">
                    Language
                  </label>
                  <select
                    value={form.language}
                    onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>{l.toUpperCase()}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1">
                    Default Desk
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1">
                    Type
                  </label>
                  <select
                    value={form.sourceType}
                    onChange={(e) => setForm((f) => ({ ...f, sourceType: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9]"
                  >
                    {SOURCE_TYPES.map((t) => (
                      <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-xs text-ink-soft dark:text-[#C8C2B8]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                  />
                  Active in pipeline
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.summaryAllowed}
                    onChange={(e) => setForm((f) => ({ ...f, summaryAllowed: e.target.checked }))}
                  />
                  Allow summaries
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.healthTrusted}
                    onChange={(e) => setForm((f) => ({ ...f, healthTrusted: e.target.checked }))}
                  />
                  Health trusted
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-paper-line dark:border-ink-rule">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-sm border border-paper-line dark:border-ink-rule text-ink-soft dark:text-[#C8C2B8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold rounded-sm bg-lapis text-white dark:bg-lapis-dark dark:text-ink-obsidian hover:bg-lapis-hover disabled:opacity-55"
                >
                  {saving ? 'Saving...' : editingSource ? 'Save Changes' : 'Add Source'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirm modal */}
      {deletingSource && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule rounded-sm p-6"
          >
            <h2 className="font-display text-xl font-semibold text-ink dark:text-[#F2EFE9] mb-2">
              Delete {deletingSource.name}?
            </h2>
            <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mb-6">
              This removes the RSS source from your registry. If you only want to stop fetching temporarily, toggle <strong>Active</strong> off instead.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingSource(null)}
                className="px-4 py-2 text-xs font-semibold rounded-sm border border-paper-line dark:border-ink-rule text-ink-soft dark:text-[#C8C2B8]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deletingSource.id}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold rounded-sm bg-red-700 hover:bg-red-800 text-white disabled:opacity-55"
              >
                {busyId === deletingSource.id ? 'Deleting...' : 'Delete Source'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminSourcesView;
