import React, { useEffect, useState, useCallback } from 'react';
import {
  RefreshCw,
  Languages,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Pin
} from 'lucide-react';
import { adminService } from '../services/api';

const LANG_LABELS = {
  en: 'English',
  fr: 'French',
  ar: 'Arabic'
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const formatCategory = (cat) =>
  cat ? cat.charAt(0).toUpperCase() + cat.slice(1) : 'News';

const AdminOverviewView = ({ onNavigate, unreadMessages = 0 }) => {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [warming, setWarming] = useState(false);
  const [warmNotice, setWarmNotice] = useState(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.getOverview();
      setOverview(data);
    } catch (err) {
      setError(err.message || 'Failed to load newsroom overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleWarmTranslations = async () => {
    setWarming(true);
    setWarmNotice(null);
    try {
      const res = await adminService.warmTranslations();
      setWarmNotice({ type: 'success', text: res?.message || 'Translation warm-up started.' });
    } catch (err) {
      setWarmNotice({ type: 'error', text: err.message || 'Could not start translation warm-up.' });
    } finally {
      setWarming(false);
    }
  };

  const go = (view, filter = null) => {
    if (onNavigate) onNavigate(view, filter);
  };

  if (loading && !overview) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-9 w-56 bg-paper-tint dark:bg-ink-charcoal rounded-sm" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-paper-line dark:bg-ink-rule border border-paper-line dark:border-ink-rule">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 bg-paper-card dark:bg-ink-charcoal" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-64 bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule" />
          <div className="lg:col-span-4 h-64 bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule" />
        </div>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-10 text-center">
        <AlertTriangle className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto mb-2.5" strokeWidth={1.75} />
        <h2 className="font-display text-xl font-semibold mb-1">Could not load overview</h2>
        <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mb-5">{error}</p>
        <button
          type="button"
          onClick={loadOverview}
          className="px-4 py-2 text-xs font-semibold rounded-sm bg-lapis text-white dark:bg-lapis-dark dark:text-ink-obsidian"
        >
          Retry
        </button>
      </div>
    );
  }

  const totals = overview?.totals || {};
  const photo = overview?.photoCoverage || { withImage: 0, missingImage: 0, pct: 0 };
  const regions = overview?.regions || { tunisia: 0, world: 0 };
  const categories = overview?.categories || [];
  const translations = overview?.translations || [];
  const dailyActivity = overview?.dailyActivity || [];
  const failingList = overview?.failingSourcesList || [];
  const topSources = overview?.topSources || [];
  const recentStories = overview?.recentStories || [];

  const maxDailyTotal = Math.max(1, ...dailyActivity.map((d) => d.total || 0));
  const maxCategoryCount = Math.max(1, ...categories.map((c) => c.count || 0));
  const editionTotal = translations[0]?.editionTotal || 0;
  const minEditionPct = translations.length
    ? Math.min(...translations.map((t) => t.editionPct || 0))
    : 0;

  const attentionRows = [
    {
      label: totals.failingSources > 0 ? 'Failing RSS feeds' : 'RSS feeds healthy',
      meta: `${totals.staleSourcesCount || 0} stale over 24h`,
      value: totals.failingSources || 0,
      tone: totals.failingSources > 0 ? 'warn' : 'ok',
      action: () => go('sources', { health: totals.failingSources > 0 ? 'error' : 'all' })
    },
    {
      label: 'Stories missing photos',
      meta: 'Add or replace cover URLs',
      value: photo.missingImage || 0,
      tone: 'neutral',
      action: () => go('stories', { image: 'missing' })
    },
    {
      label: 'Pinned on front page',
      meta: 'Prioritized above chronological feed',
      value: totals.pinnedStories || 0,
      tone: 'accent',
      action: () => go('stories', { status: 'pinned' })
    },
    {
      label: 'Hidden stories',
      meta: 'Unpublished, restorable anytime',
      value: totals.hiddenStories || 0,
      tone: 'neutral',
      action: () => go('stories', { status: 'hidden' })
    },
    {
      label: 'Unread reader messages',
      meta: 'Sent via the Contact page',
      value: unreadMessages,
      tone: unreadMessages > 0 ? 'accent' : 'neutral',
      action: () => go('messages')
    }
  ];

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-paper-line dark:border-ink-rule">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-ink dark:text-[#F2EFE9]">
            Overview
          </h1>
          <p className="text-xs sm:text-[13px] text-ink-soft dark:text-[#B8B2A8] mt-1 tabular-nums">
            Latest story {formatDateTime(overview?.newestStoryAt)}
            {overview?.hoursSinceLastStory !== null && overview?.hoursSinceLastStory !== undefined && (
              <span className="text-ink-muted dark:text-[#9E988E]">
                {' '}({overview.hoursSinceLastStory < 1 ? '<1h ago' : `${overview.hoursSinceLastStory}h ago`})
              </span>
            )}
            {' · '}Last feed fetch {formatDateTime(overview?.lastSourceFetchAt)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleWarmTranslations}
            disabled={warming}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9] hover:border-lapis dark:hover:border-lapis-dark transition-colors disabled:opacity-55 whitespace-nowrap"
          >
            <Languages size={14} strokeWidth={1.75} />
            {warming ? 'Starting…' : 'Warm translations'}
          </button>
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-sm bg-lapis text-white dark:bg-lapis-dark dark:text-ink-obsidian hover:opacity-90 transition-opacity disabled:opacity-55 whitespace-nowrap"
          >
            <RefreshCw size={14} strokeWidth={1.75} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {warmNotice && (
        <div
          role="status"
          className={`px-4 py-2.5 text-sm border rounded-sm ${
            warmNotice.type === 'success'
              ? 'border-paper-line dark:border-ink-rule bg-paper-tint dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9]'
              : 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200'
          }`}
        >
          {warmNotice.text}
        </div>
      )}

      {/* Single-row hairline KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-paper-line dark:bg-ink-rule border border-paper-line dark:border-ink-rule">
        <button
          type="button"
          onClick={() => go('stories', { status: 'visible' })}
          className="text-left bg-paper-card dark:bg-ink-charcoal hover:bg-paper-tint/60 dark:hover:bg-ink-obsidian/50 p-5 transition-colors"
        >
          <p className="text-xs font-medium text-ink-muted dark:text-[#9E988E]">Live stories</p>
          <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-ink dark:text-[#F2EFE9]">
            {(totals.visibleStories ?? totals.stories ?? 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-ink-soft dark:text-[#B8B2A8] tabular-nums">
            +{totals.storiesLatest24h || 0} in 24h · {regions.tunisia || 0} TN / {regions.world || 0} World
          </p>
        </button>

        <button
          type="button"
          onClick={() => go('stories', { image: 'missing' })}
          className="text-left bg-paper-card dark:bg-ink-charcoal hover:bg-paper-tint/60 dark:hover:bg-ink-obsidian/50 p-5 transition-colors"
        >
          <p className="text-xs font-medium text-ink-muted dark:text-[#9E988E]">Photo coverage</p>
          <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-ink dark:text-[#F2EFE9]">
            {photo.pct}%
          </p>
          <p className="mt-1 text-xs text-ink-soft dark:text-[#B8B2A8] tabular-nums">
            {photo.withImage.toLocaleString()} with · {photo.missingImage.toLocaleString()} missing
          </p>
        </button>

        <button
          type="button"
          onClick={() => go('sources')}
          className="text-left bg-paper-card dark:bg-ink-charcoal hover:bg-paper-tint/60 dark:hover:bg-ink-obsidian/50 p-5 transition-colors"
        >
          <p className="text-xs font-medium text-ink-muted dark:text-[#9E988E]">Active sources</p>
          <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-ink dark:text-[#F2EFE9]">
            {totals.activeSources || 0}
            <span className="text-base font-normal text-ink-muted dark:text-[#8E887E]">
              {' / '}
              {totals.sources || 0}
            </span>
          </p>
          <p
            className={`mt-1 text-xs tabular-nums ${
              totals.failingSources > 0
                ? 'text-amber-700 dark:text-amber-400 font-medium'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {totals.failingSources > 0 ? `${totals.failingSources} reporting errors` : 'All feeds healthy'}
          </p>
        </button>

        <div className="bg-paper-card dark:bg-ink-charcoal p-5">
          <p className="text-xs font-medium text-ink-muted dark:text-[#9E988E]">Translation readiness</p>
          <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-ink dark:text-[#F2EFE9]">
            {overview?.translationAvgPct || 0}%
          </p>
          <p className="mt-1 text-xs text-ink-soft dark:text-[#B8B2A8] tabular-nums">
            Latest 24h ({editionTotal}): min {minEditionPct}%
          </p>
        </div>
      </section>

      {/* Main row: 7-day volume (8 cols) + Needs attention (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-5 sm:p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink dark:text-[#F2EFE9]">
                7-day story volume
              </h2>
              <p className="text-xs text-ink-muted dark:text-[#9E988E] mt-0.5 tabular-nums">
                {totals.storiesLatest7d || 0} stories · {totals.multiSourceStories || 0} multi-source clusters overall
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-medium text-ink-soft dark:text-[#C8C2B8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-lapis dark:bg-lapis-dark inline-block" />
                Tunisia
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-ink/75 dark:bg-[#8E887E] inline-block" />
                World
              </span>
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-end">
            <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end h-44 pt-4 border-b border-paper-line dark:border-ink-rule">
              {dailyActivity.map((day) => {
                const totalPct = Math.round(((day.total || 0) / maxDailyTotal) * 100);
                const tnShare = day.total > 0 ? Math.round((day.tunisia / day.total) * 100) : 0;
                const worldShare = 100 - tnShare;
                return (
                  <div
                    key={day.date}
                    title={`${day.label}: ${day.total} total (${day.tunisia} Tunisia, ${day.world} World)`}
                    className="flex flex-col items-center justify-end h-full"
                  >
                    <span className="text-[11px] font-medium tabular-nums text-ink-soft dark:text-[#C8C2B8] mb-1.5">
                      {day.total}
                    </span>
                    <div
                      className="w-full max-w-[42px] flex flex-col justify-end overflow-hidden"
                      style={{ height: `${Math.max(day.total > 0 ? 6 : 0, totalPct)}%` }}
                    >
                      {day.world > 0 && (
                        <div
                          className="w-full bg-ink/75 dark:bg-[#8E887E]"
                          style={{ height: `${worldShare}%` }}
                        />
                      )}
                      {day.tunisia > 0 && (
                        <div
                          className="w-full bg-lapis dark:bg-lapis-dark"
                          style={{ height: `${tnShare}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-7 gap-2 sm:gap-4 mt-2.5">
              {dailyActivity.map((day) => (
                <span
                  key={day.date}
                  className="text-center text-[11px] text-ink-muted dark:text-[#9E988E] tabular-nums"
                >
                  {day.label}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-4 bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule flex flex-col">
          <div className="px-5 py-4 border-b border-paper-line dark:border-ink-rule">
            <h2 className="font-display text-lg font-semibold text-ink dark:text-[#F2EFE9]">
              Queue & checks
            </h2>
          </div>
          <div className="divide-y divide-paper-line dark:divide-ink-rule flex-1">
            {attentionRows.map((row) => (
              <button
                key={row.label}
                type="button"
                onClick={row.action}
                className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-paper-tint/60 dark:hover:bg-ink-obsidian/40 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-ink dark:text-[#F2EFE9] truncate">
                    {row.label}
                  </p>
                  <p className="text-[11px] text-ink-muted dark:text-[#9E988E] truncate">
                    {row.meta}
                  </p>
                </div>
                <span
                  className={`text-sm font-semibold tabular-nums shrink-0 ${
                    row.tone === 'warn'
                      ? 'text-amber-700 dark:text-amber-400'
                      : row.tone === 'ok'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : row.tone === 'accent'
                          ? 'text-lapis dark:text-lapis-dark'
                          : 'text-ink dark:text-[#F2EFE9]'
                  }`}
                >
                  {row.value.toLocaleString()}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Translations + Desk Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-ink dark:text-[#F2EFE9]">
            Translations by language
          </h2>
          <p className="text-xs text-ink-muted dark:text-[#9E988E] mt-0.5 mb-5">
            Archive coverage vs latest 24h edition readiness
          </p>

          <div className="space-y-4">
            {translations.map((row) => (
              <div key={row.language}>
                <div className="flex items-baseline justify-between text-xs mb-1.5 gap-2">
                  <span className="font-medium text-sm text-ink dark:text-[#F2EFE9]">
                    {LANG_LABELS[row.language] || row.language.toUpperCase()}
                  </span>
                  <span className="tabular-nums text-ink-soft dark:text-[#B8B2A8]">
                    All <strong className="text-ink dark:text-[#F2EFE9]">{row.coveragePct}%</strong> · 24h{' '}
                    <strong className="text-lapis dark:text-lapis-dark">{row.editionPct}%</strong>
                  </span>
                </div>
                <div className="h-1.5 w-full bg-paper-tint dark:bg-ink-obsidian overflow-hidden">
                  <div
                    className="h-full bg-lapis dark:bg-lapis-dark transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, row.coveragePct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-ink dark:text-[#F2EFE9]">
            Desk breakdown
          </h2>
          <p className="text-xs text-ink-muted dark:text-[#9E988E] mt-0.5 mb-5">
            Select a desk to filter stories directly
          </p>

          <div className="space-y-3">
            {categories.map((item) => {
              const pct = Math.round(((item.count || 0) / maxCategoryCount) * 100);
              return (
                <button
                  key={item.category}
                  type="button"
                  onClick={() => go('stories', { category: item.category })}
                  className="w-full flex items-center gap-3 group text-left"
                >
                  <span className="w-20 text-xs font-medium text-ink-soft dark:text-[#C8C2B8] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors">
                    {formatCategory(item.category)}
                  </span>
                  <div className="flex-1 h-1.5 bg-paper-tint dark:bg-ink-obsidian overflow-hidden">
                    <div
                      className="h-full bg-ink/80 dark:bg-[#C8C2B8] group-hover:bg-lapis dark:group-hover:bg-lapis-dark transition-colors"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-12 text-right text-xs font-semibold tabular-nums text-ink dark:text-[#F2EFE9]">
                    {(item.count || 0).toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Top Outlets + Feed Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-5 sm:p-6">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-ink dark:text-[#F2EFE9]">
              Top outlets
            </h2>
            <button
              type="button"
              onClick={() => go('sources')}
              className="text-xs font-semibold text-lapis dark:text-lapis-dark hover:underline whitespace-nowrap"
            >
              Manage sources
            </button>
          </div>

          {topSources.length === 0 ? (
            <p className="text-sm text-ink-muted dark:text-[#9E988E] py-6 text-center">No source stats yet.</p>
          ) : (
            <div className="divide-y divide-paper-line dark:divide-ink-rule">
              {topSources.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => go('sources', { query: src.name, health: 'all', region: 'all' })}
                  className="w-full text-left py-2.5 flex items-center justify-between gap-3 text-sm group hover:bg-paper-tint/50 dark:hover:bg-ink-obsidian/40 px-2 -mx-2 rounded-sm transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark truncate transition-colors">
                      {src.name}
                    </p>
                    <p className="text-[11px] text-ink-muted dark:text-[#9E988E]">
                      {src.region === 'tunisia' ? 'Tunisia' : 'World'} · {src.language.toUpperCase()}
                      {src.lastStatus === 'error' ? ' · Error' : ''}
                      {!src.active ? ' · Paused' : ''}
                    </p>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-ink dark:text-[#F2EFE9] shrink-0">
                    {src.itemCount.toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-5 sm:p-6">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-ink dark:text-[#F2EFE9]">
              Feed alerts
            </h2>
            {failingList.length > 0 && (
              <button
                type="button"
                onClick={() => go('sources', { health: 'error' })}
                className="text-xs font-semibold text-lapis dark:text-lapis-dark hover:underline whitespace-nowrap"
              >
                Inspect all
              </button>
            )}
          </div>

          {failingList.length === 0 ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" strokeWidth={1.75} />
              <p className="text-sm font-medium text-ink dark:text-[#F2EFE9]">All feeds operating normally</p>
              <p className="text-xs text-ink-muted dark:text-[#9E988E] mt-0.5">
                No fetch errors recorded on any RSS source.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-paper-line dark:divide-ink-rule">
              {failingList.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => go('sources', { query: src.name, health: 'error', region: 'all' })}
                  className="w-full text-left py-2.5 flex items-start justify-between gap-3 group hover:bg-paper-tint/50 dark:hover:bg-ink-obsidian/40 px-2 -mx-2 rounded-sm transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors">
                      {src.name}
                      {!src.active && (
                        <span className="ml-2 text-[11px] font-normal text-ink-muted">Paused</span>
                      )}
                    </p>
                    <p className="text-xs text-ink-muted dark:text-[#9E988E] mt-0.5 line-clamp-1">
                      {src.lastError || 'Unknown fetch error'}
                    </p>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-400 shrink-0">
                    {src.consecutiveFailures || 1}x fail
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Latest ingested stories table */}
      <section className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-paper-line dark:border-ink-rule flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-ink dark:text-[#F2EFE9]">
            Latest ingested stories
          </h2>
          <button
            type="button"
            onClick={() => go('stories')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-lapis dark:text-lapis-dark hover:underline whitespace-nowrap"
          >
            Open stories
            <ArrowRight size={13} strokeWidth={1.75} />
          </button>
        </div>

        {recentStories.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-muted dark:text-[#9E988E]">
            No stories found in the pipeline yet.
          </div>
        ) : (
          <div className="divide-y divide-paper-line dark:divide-ink-rule">
            {recentStories.map((story) => {
              const isArabic = story.language === 'ar';
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => go('stories', { inspectId: story.id })}
                  className="w-full text-left px-5 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-paper-tint/50 dark:hover:bg-ink-obsidian/40 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      dir={isArabic ? 'rtl' : 'ltr'}
                      className={`text-[13.5px] font-medium text-ink dark:text-[#F2EFE9] truncate ${
                        isArabic ? 'font-arabic text-right sm:text-left' : ''
                      }`}
                    >
                      {story.pinned && (
                        <Pin size={12} className="inline mr-1.5 text-lapis dark:text-lapis-dark -mt-0.5" />
                      )}
                      {story.title}
                    </p>
                    <p className="text-[11px] text-ink-muted dark:text-[#9E988E] mt-0.5 tabular-nums">
                      {story.region === 'tunisia' ? 'Tunisia' : 'World'} · {formatCategory(story.category)} · {story.language.toUpperCase()} · {story.sourceCount} {story.sourceCount === 1 ? 'source' : 'sources'}
                      {!story.hasImage ? ' · No photo' : ''}
                      {story.hidden ? ' · Hidden' : ''}
                    </p>
                  </div>
                  <span className="text-xs text-ink-muted dark:text-[#9E988E] tabular-nums shrink-0">
                    {formatDateTime(story.lastUpdatedAt)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default AdminOverviewView;
