import React from 'react';
import { formatRelativeTime, isArabicText, normalizeArticleId } from '../utils/shareUtils';
import { DailyBriefSkeleton } from './LoadingSkeleton';

const LANG_NAMES = {
  ar: 'Arabic',
  fr: 'French',
  en: 'English',
};

const DailyBriefStrip = ({ stories = [], onArticleClick, loading = false, id = 'daily-brief' }) => {
  if (loading) {
    return (
      <section id={id} aria-label="Daily Brief">
        <div className="flex items-baseline justify-between pb-3 mb-1 border-b border-ink dark:border-[#F2EFE9]">
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink dark:text-[#F2EFE9]">
            Daily Brief
          </h2>
          <span className="text-[11px] uppercase tracking-[0.12em] text-ink-muted dark:text-[#9E988E]">
            Top Five
          </span>
        </div>
        <DailyBriefSkeleton />
      </section>
    );
  }

  if (!stories || stories.length === 0) return null;

  return (
    <section id={id} aria-label="Daily Brief">
      <div className="flex items-baseline justify-between pb-3 mb-1 border-b border-ink dark:border-[#F2EFE9]">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink dark:text-[#F2EFE9]">
          Daily Brief
        </h2>
        <span className="text-[11px] uppercase tracking-[0.12em] text-ink-muted dark:text-[#9E988E] tabular-nums">
          01–0{stories.length}
        </span>
      </div>

      <ol className="divide-y divide-paper-line dark:divide-ink-rule">
        {stories.map((story, idx) => {
          const activeLang = story.displayLanguage || story.language;
          const origLang = story.originalLanguage || story.language;
          const isRtl = isArabicText(story.title, activeLang);
          const sourceCount =
            story.sourceCount || (Array.isArray(story.sources) ? story.sources.length : 1);
          const isTranslated =
            Boolean(story.translated) && origLang && activeLang && origLang !== activeLang;
          const metaParts = [
            story.sourceName || story.category || 'Dispatch',
            formatRelativeTime(story.publishedAt || story.createdAt),
            sourceCount > 1 ? `${sourceCount} outlets` : null,
          ].filter(Boolean);

          return (
            <li key={normalizeArticleId(story) || `brief-${idx}`}>
              <button
                type="button"
                onClick={() => onArticleClick && onArticleClick(story)}
                className="group w-full text-left py-4 flex items-start gap-4 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark rounded-sm"
              >
                <span
                  aria-hidden="true"
                  className="font-display text-[1.45rem] leading-none font-normal text-lapis dark:text-lapis-dark tabular-nums pt-0.5 shrink-0 w-7"
                >
                  0{idx + 1}
                </span>

                <div className="min-w-0 flex-1">
                  <h3
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className={`text-[15px] leading-[1.38] font-medium text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors line-clamp-3 ${
                      isRtl ? 'font-arabic text-right' : 'font-display text-left'
                    }`}
                  >
                    <span className="editorial-underline">{story.title}</span>
                  </h3>

                  <div
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-ink-muted dark:text-[#9E988E] tabular-nums"
                  >
                    {metaParts.map((part, i) => (
                      <React.Fragment key={`${part}-${i}`}>
                        {i > 0 && <span aria-hidden="true">·</span>}
                        <span className={i === 0 ? 'truncate max-w-[140px]' : 'shrink-0'}>
                          {part}
                        </span>
                      </React.Fragment>
                    ))}
                    {isTranslated && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0 italic text-ink-soft dark:text-[#B6AFA4]">
                          from {LANG_NAMES[origLang] || origLang.toUpperCase()}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

export default DailyBriefStrip;
