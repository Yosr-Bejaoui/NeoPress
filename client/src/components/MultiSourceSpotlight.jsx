import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { formatRelativeTime, isArabicText, normalizeArticleId } from '../utils/shareUtils';

const LANG_LABEL = {
  ar: 'AR',
  fr: 'FR',
  en: 'EN',
};

const MultiSourceSpotlight = ({ stories = [], onArticleClick, onViewAll, loading = false }) => {
  const candidates = (stories || []).filter((s) => {
    const count = s?.sourceCount || (Array.isArray(s?.sources) ? s.sources.length : 1);
    return count > 1;
  });

  if (loading || candidates.length === 0) return null;

  const spotlight = candidates.slice(0, 3);

  return (
    <section
      aria-label="Multi-Source Spotlight"
      className="bg-paper-tint dark:bg-ink-band border-y border-paper-line dark:border-ink-rule py-10 sm:py-12 my-12"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 mb-7 border-b border-ink/20 dark:border-ink-rule">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-lapis dark:text-lapis-dark mb-1">
              Cross-Outlet Perspective
            </p>
            <h2 className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-ink dark:text-[#F2EFE9]">
              One Story, Multiple Languages
            </h2>
          </div>

          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="group inline-flex items-center gap-1 text-[13px] font-medium text-ink dark:text-[#F2EFE9] hover:text-lapis dark:hover:text-lapis-dark transition-colors whitespace-nowrap shrink-0"
            >
              <span className="editorial-underline">View all multi-source</span>
              <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" strokeWidth={1.75} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 lg:gap-0 lg:divide-x lg:divide-paper-line dark:lg:divide-ink-rule">
          {spotlight.map((story, idx) => {
            const activeLang = story.displayLanguage || story.language;
            const isRtl = isArabicText(story.title, activeLang);
            const sources = Array.isArray(story.sources) ? story.sources : [];
            const sourceCount = story.sourceCount || sources.length || 1;
            const visibleSources = sources.slice(0, 3);
            const paddingClass =
              idx === 0
                ? 'lg:pr-8'
                : idx === spotlight.length - 1
                  ? 'lg:pl-8'
                  : 'lg:px-8';

            return (
              <article
                key={normalizeArticleId(story) || `spot-${idx}`}
                className={`flex flex-col ${paddingClass}`}
              >
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="flex items-center gap-1.5 text-[12px] text-ink-muted dark:text-[#9E988E] mb-2.5 tabular-nums"
                >
                  <span className="text-lapis dark:text-lapis-dark font-semibold">
                    {sourceCount} perspectives
                  </span>
                  {story.region && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{story.region}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{formatRelativeTime(story.publishedAt || story.createdAt)}</span>
                </div>

                <button
                  type="button"
                  onClick={() => onArticleClick && onArticleClick(story)}
                  className="group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark rounded-sm mb-5"
                >
                  <h3
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className={`text-xl leading-[1.28] font-semibold text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors line-clamp-3 ${
                      isRtl ? 'font-arabic text-right' : 'font-display text-left'
                    }`}
                  >
                    <span className="editorial-underline">{story.title}</span>
                  </h3>
                </button>

                {visibleSources.length > 0 && (
                  <ul className="mt-auto border-t border-ink/15 dark:border-ink-rule divide-y divide-paper-line dark:divide-ink-rule">
                    {visibleSources.map((src, sIdx) => {
                      const srcRtl = isArabicText(src.title, src.language);
                      const langCode = src.language
                        ? LANG_LABEL[src.language] || src.language.toUpperCase()
                        : null;
                      return (
                        <li key={`${src.outletName || 'src'}-${sIdx}`}>
                          <button
                            type="button"
                            onClick={() => onArticleClick && onArticleClick(story)}
                            className="w-full py-2.5 text-left group focus:outline-none"
                          >
                            <div
                              dir={srcRtl ? 'rtl' : 'ltr'}
                              className="flex items-center gap-1.5 text-[11px] text-ink-muted dark:text-[#9E988E] mb-0.5"
                            >
                              <span className="font-semibold text-ink-soft dark:text-[#C8C2B8]">
                                {src.outletName || 'Outlet'}
                              </span>
                              {langCode && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums tracking-wider">{langCode}</span>
                                </>
                              )}
                            </div>
                            <p
                              dir={srcRtl ? 'rtl' : 'ltr'}
                              className={`text-[13px] leading-snug text-ink-soft dark:text-[#D1CBC1] group-hover:text-ink dark:group-hover:text-[#F2EFE9] transition-colors line-clamp-2 ${
                                srcRtl ? 'font-arabic text-right' : 'text-left'
                              }`}
                            >
                              {src.title || story.title}
                            </p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default MultiSourceSpotlight;
