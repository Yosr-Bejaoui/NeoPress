import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Share2,
  Bookmark,
  ExternalLink,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { storyService } from '../services/api';
import {
  getArticleImage,
  getFallbackArticleImage,
  isAcceptableImageQuality,
  isLowQualityImageUrl,
  isValidHttpUrl,
} from '../utils/storyImages';
import {
  copyTextToClipboard,
  formatRelativeTime,
  getStoryShareUrl,
  isArabicText,
  normalizeArticleId,
  readUserPrefs,
  writeUserPrefs,
} from '../utils/shareUtils';

const getSafeExternalUrl = (raw) => {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
};

const FONT_SIZE_CLASSES = {
  sm: 'text-[15px] leading-[1.75]',
  base: 'text-[17px] leading-[1.8]',
  lg: 'text-[19px] leading-[1.85]',
};

const FONT_ORDER = ['sm', 'base', 'lg'];

const LANG_BADGE_LABELS = {
  ar: 'AR',
  fr: 'FR',
  en: 'EN',
};

const READER_LANG_OPTIONS = [
  { code: 'ar', label: 'AR', fullLabel: 'العربية' },
  { code: 'fr', label: 'FR', fullLabel: 'French' },
  { code: 'en', label: 'EN', fullLabel: 'English' },
];

const LANG_FULL_NAMES = {
  ar: 'Arabic',
  fr: 'French',
  en: 'English',
};

const ArticlePopup = ({
  article,
  onClose,
  onNavigate,
  allArticles,
  isOpen,
  onStoryUpdated,
  isSaved = false,
  onToggleSave,
  preferredLanguage = 'all',
}) => {
  const [relatedArticles, setRelatedArticles] = useState([]);
  const contentRef = useRef(null);
  const [progress, setProgress] = useState(0);
  const modalRef = useRef(null);
  const closeBtnRef = useRef(null);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fontSize, setFontSize] = useState(() => readUserPrefs().fontSize || 'base');

  const [localSummary, setLocalSummary] = useState('');
  const [localSummaryVerified, setLocalSummaryVerified] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const [previewParagraphs, setPreviewParagraphs] = useState([]);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewTranslated, setPreviewTranslated] = useState(false);
  const [previewDisplayLang, setPreviewDisplayLang] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [viewLang, setViewLang] = useState(() => {
    if (preferredLanguage && preferredLanguage !== 'all') return preferredLanguage;
    return article?.displayLanguage || article?.language || 'en';
  });
  const [displayImage, setDisplayImage] = useState('');
  const [imageHidden, setImageHidden] = useState(false);
  const attemptedSummaryIdsRef = useRef(new Set());
  const summaryKeyErrorRef = useRef('');
  const activeArticleIdRef = useRef(null);

  const articleId = normalizeArticleId(article);
  const originalLanguage = article?.originalLanguage || article?.language || 'en';
  const effectiveLang = previewDisplayLang || viewLang || article?.displayLanguage || originalLanguage;
  const displayTitle =
    previewTitle ||
    (viewLang === (article?.displayLanguage || originalLanguage)
      ? article?.title
      : article?.originalTitle || article?.title) ||
    'Untitled Article';
  const isRtl = isArabicText(displayTitle, effectiveLang);
  const isTranslatedView =
    Boolean(article?.isPipelineStory) &&
    (previewTranslated || (Boolean(previewDisplayLang) && previewDisplayLang !== originalLanguage));
  const textSizeClass = FONT_SIZE_CLASSES[fontSize] || FONT_SIZE_CLASSES.base;

  const updateFontSize = (next) => {
    setFontSize(next);
    writeUserPrefs({ fontSize: next });
  };

  const cycleFontSize = () => {
    const idx = FONT_ORDER.indexOf(fontSize);
    const next = FONT_ORDER[(idx + 1) % FONT_ORDER.length];
    updateFontSize(next);
  };

  const requestSummary = useCallback(
    async (targetArticle) => {
      if (!targetArticle?.isPipelineStory || !targetArticle?.storyId) return;
      const targetId = targetArticle.id;
      activeArticleIdRef.current = targetId;
      setSummaryLoading(true);
      setSummaryError('');
      try {
        const data = await storyService.summarizeStory(targetArticle.storyId, targetArticle.language);
        if (activeArticleIdRef.current !== targetId) return;
        summaryKeyErrorRef.current = '';
        const summaryText = data?.summary || '';
        const verified = data?.summaryVerified === true;
        setLocalSummary(summaryText);
        setLocalSummaryVerified(verified);
        if (summaryText && onStoryUpdated) {
          onStoryUpdated(targetId, {
            summary: summaryText,
            summaryLanguage: data?.summaryLanguage || targetArticle.language,
            summaryVerified: verified,
            summaryMode: 'summary',
            content: summaryText,
          });
        }
      } catch (err) {
        if (activeArticleIdRef.current !== targetId) return;
        if (err.code === 'GEMINI_KEY_ERROR') {
          summaryKeyErrorRef.current = err.message;
        }
        setSummaryError(err.message || 'Failed to generate AI summary.');
      } finally {
        if (activeArticleIdRef.current === targetId) {
          setSummaryLoading(false);
        }
      }
    },
    [onStoryUpdated]
  );

  useEffect(() => {
    if (!isOpen || !article) return;
    const currentId = article.id;
    activeArticleIdRef.current = currentId;

    setLocalSummary(article.summary || '');
    setLocalSummaryVerified(article.summaryVerified === true);
    setSummaryError(article.summary ? '' : summaryKeyErrorRef.current);
    setSummaryLoading(false);

    if (
      article.isPipelineStory &&
      article.storyId &&
      article.aiSummariesEnabled !== false &&
      !article.summary &&
      !summaryKeyErrorRef.current &&
      !attemptedSummaryIdsRef.current.has(article.storyId)
    ) {
      attemptedSummaryIdsRef.current.add(article.storyId);
      requestSummary(article);
    }
  }, [
    isOpen,
    article?.id,
    article?.storyId,
    article?.summary,
    article?.summaryVerified,
    article?.isPipelineStory,
    article?.aiSummariesEnabled,
    requestSummary,
  ]);

  useEffect(() => {
    if (!isOpen || !article) return;
    const nextLang =
      preferredLanguage && preferredLanguage !== 'all'
        ? preferredLanguage
        : article.displayLanguage || article.language || 'en';
    setViewLang(nextLang);
    setPreviewTitle('');
    setPreviewTranslated(false);
    setPreviewDisplayLang(null);
  }, [isOpen, article?.id, preferredLanguage]);

  useEffect(() => {
    if (!isOpen || !article) return;
    let active = true;
    const fallback = getArticleImage(article);
    setImageHidden(false);
    setDisplayImage((prev) =>
      prev && isValidHttpUrl(prev) && article.image === prev ? prev : fallback
    );
    setPreviewParagraphs([]);
    setPreviewTitle('');
    setPreviewTranslated(false);
    setPreviewDisplayLang(null);

    if (article.isPipelineStory && article.storyId) {
      setPreviewLoading(true);
      storyService.getStoryPreview(article.storyId, viewLang).then((preview) => {
        if (!active) return;
        setPreviewLoading(false);
        if (preview?.paragraphs?.length) {
          setPreviewParagraphs(preview.paragraphs);
        } else if (preview?.description && preview.description.length >= 40) {
          setPreviewParagraphs([preview.description]);
        }
        if (preview?.title) {
          setPreviewTitle(preview.title);
        }
        if (preview?.displayLanguage) {
          setPreviewDisplayLang(preview.displayLanguage);
        }
        setPreviewTranslated(preview?.translated === true);
        if (
          preview?.imageUrl &&
          isValidHttpUrl(preview.imageUrl) &&
          !isLowQualityImageUrl(preview.imageUrl) &&
          !isValidHttpUrl(article.image)
        ) {
          setDisplayImage(preview.imageUrl);
          if (onStoryUpdated) {
            onStoryUpdated(article.id, { image: preview.imageUrl });
          }
        }
      });
    } else {
      setPreviewLoading(false);
    }

    return () => {
      active = false;
    };
  }, [
    isOpen,
    article?.id,
    article?.storyId,
    article?.image,
    article?.isPipelineStory,
    viewLang,
    onStoryUpdated,
  ]);

  useEffect(() => {
    if (article && allArticles) {
      const currentId = normalizeArticleId(article);
      const related = allArticles
        .filter((a) => normalizeArticleId(a) !== currentId && a.category === article.category)
        .slice(0, 3);
      setRelatedArticles(related);
      if (contentRef.current) {
        contentRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }, [article, allArticles]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      const tag = (event.target && event.target.tagName) || '';
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (isTyping || event.metaKey || event.ctrlKey || event.altKey) return;

      const key = event.key.toLowerCase();
      if ((event.key === 'ArrowRight' || key === 'j') && allArticles) {
        const currentId = normalizeArticleId(article);
        const idx = allArticles.findIndex((a) => normalizeArticleId(a) === currentId);
        if (idx >= 0 && idx < allArticles.length - 1) {
          onNavigate && onNavigate(allArticles[idx + 1]);
        }
      }
      if ((event.key === 'ArrowLeft' || key === 'k') && allArticles) {
        const currentId = normalizeArticleId(article);
        const idx = allArticles.findIndex((a) => normalizeArticleId(a) === currentId);
        if (idx > 0) {
          onNavigate && onNavigate(allArticles[idx - 1]);
        }
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
      setTimeout(() => {
        closeBtnRef.current?.focus();
      }, 0);
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose, allArticles, article, onNavigate]);

  useEffect(() => {
    const el = contentRef.current;
    if (!isOpen || !el) return;
    const onScroll = () => {
      const total = el.scrollHeight - el.clientHeight;
      const pct = total > 0 ? Math.min(100, Math.max(0, (el.scrollTop / total) * 100)) : 0;
      setProgress(pct);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, [isOpen, article?.id]);

  if (!isOpen || !article) {
    return null;
  }

  const formatDate = (dateString) => {
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return '';
    }
  };

  const getReadTime = (text) => {
    if (!text) return '2 min read';
    const words = String(text).trim().split(/\s+/).length;
    return `${Math.max(1, Math.ceil(words / 200))} min read`;
  };

  const handleSave = () => {
    if (onToggleSave && articleId) {
      onToggleSave(articleId);
    }
  };

  const handleShare = async (platform) => {
    const shareLang = article.isPipelineStory && article.storyId ? viewLang : undefined;
    const url = getStoryShareUrl(article, shareLang);
    const title = displayTitle || 'Check out this story';

    switch (platform) {
      case 'twitter':
        window.open(
          `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`,
          '_blank',
          'noopener,noreferrer'
        );
        break;
      case 'facebook':
        window.open(
          `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
          '_blank',
          'noopener,noreferrer'
        );
        break;
      case 'linkedin':
        window.open(
          `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
          '_blank',
          'noopener,noreferrer'
        );
        break;
      case 'whatsapp':
        window.open(
          `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`,
          '_blank',
          'noopener,noreferrer'
        );
        break;
      case 'copy': {
        const ok = await copyTextToClipboard(url);
        if (ok) {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
        break;
      }
      default:
        break;
    }
    setShowShareMenu(false);
  };

  const sources = Array.isArray(article.sources) ? article.sources : [];
  const sourceCount = sources.length;
  const summaryMatchesViewLang =
    Boolean(localSummary) &&
    (!article.isPipelineStory || viewLang === (article.summaryLanguage || originalLanguage));
  const displayExcerpt =
    viewLang === (article.displayLanguage || originalLanguage)
      ? article.excerpt
      : previewTitle
        ? ''
        : article.originalExcerpt || article.excerpt;
  const readingText =
    (summaryMatchesViewLang ? localSummary : '') ||
    previewParagraphs.join(' ') ||
    displayExcerpt ||
    article.content ||
    '';

  const currentIdx =
    allArticles && article
      ? allArticles.findIndex((a) => normalizeArticleId(a) === articleId)
      : -1;
  const prevArticle = currentIdx > 0 ? allArticles[currentIdx - 1] : null;
  const nextArticle =
    currentIdx >= 0 && allArticles && currentIdx < allArticles.length - 1
      ? allArticles[currentIdx + 1]
      : null;

  const headerMetaParts = [
    article.category || 'News',
    article.region || null,
    formatDate(article.publishedAt || article.createdAt) || null,
  ].filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle || 'Article reader'}
    >
      <div className="absolute inset-0 bg-ink-obsidian/70 backdrop-blur-[3px]" />

      <div
        ref={modalRef}
        className="relative bg-paper dark:bg-ink-obsidian rounded-t-xl sm:rounded-lg shadow-2xl max-w-4xl w-full h-[95vh] sm:h-auto sm:max-h-[92vh] flex flex-col overflow-hidden border border-paper-line dark:border-ink-rule"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compositor-only reading progress rule */}
        <div className="h-[2px] w-full bg-paper-line dark:bg-ink-rule flex-shrink-0 overflow-hidden">
          <div
            className="h-full w-full bg-lapis dark:bg-lapis-dark origin-left transition-transform duration-100"
            style={{ transform: `scaleX(${Math.max(0, Math.min(1, progress / 100))})` }}
          />
        </div>

        {/* Minimal Sticky Reading Room Header */}
        <div className="border-b border-paper-line dark:border-ink-rule px-4 sm:px-6 h-14 flex items-center justify-between gap-3 flex-shrink-0 bg-paper/95 dark:bg-ink-obsidian/95 backdrop-blur-sm">
          <div className="flex items-center gap-x-1.5 text-[12px] text-ink-muted dark:text-[#9E988E] min-w-0 truncate tabular-nums">
            {headerMetaParts.map((part, i) => (
              <React.Fragment key={`${part}-${i}`}>
                {i > 0 && <span aria-hidden="true">·</span>}
                <span
                  className={
                    i === 0
                      ? 'font-semibold text-lapis dark:text-lapis-dark shrink-0'
                      : i === 2
                        ? 'hidden sm:inline shrink-0'
                        : 'shrink-0'
                  }
                >
                  {part}
                </span>
              </React.Fragment>
            ))}
            <span className="hidden md:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden md:inline shrink-0">{getReadTime(readingText)}</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {article.isPipelineStory && article.storyId && (
              <div
                className="flex items-center border border-paper-line dark:border-ink-rule rounded-sm overflow-hidden text-[11px] tracking-wider"
                role="group"
                aria-label="Article language"
              >
                {READER_LANG_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setViewLang(opt.code)}
                    className={`px-2.5 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                      viewLang === opt.code
                        ? 'bg-ink dark:bg-[#F2EFE9] text-paper dark:text-ink-obsidian'
                        : 'text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9]'
                    }`}
                    title={`Read in ${opt.fullLabel}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="hidden sm:flex items-center border border-paper-line dark:border-ink-rule rounded-sm overflow-hidden text-[11px]">
              {FONT_ORDER.map((key, idx) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => updateFontSize(key)}
                  className={`px-2 py-1.5 font-medium transition-colors whitespace-nowrap ${
                    fontSize === key
                      ? 'bg-paper-tint dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9] font-semibold'
                      : 'text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9]'
                  }`}
                  aria-label={`Set font size ${key}`}
                >
                  {idx === 0 ? 'A-' : idx === 1 ? 'A' : 'A+'}
                </button>
              ))}
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              className="p-2 text-ink-soft dark:text-[#C8C2B8] hover:text-ink dark:hover:text-[#F2EFE9] rounded-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark"
              aria-label="Close article"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Scrollable 65ch Reading Column */}
        <div ref={contentRef} className="overflow-y-auto flex-1">
          <div className="px-5 sm:px-10 py-8 sm:py-10">
            <article className="max-w-[65ch] mx-auto">
              {/* Unboxed translation attribution */}
              {isTranslatedView && (
                <p
                  className={`mb-3 text-[12px] italic text-ink-muted dark:text-[#9E988E] ${
                    isRtl ? 'text-right' : 'text-left'
                  }`}
                >
                  Translated from {LANG_FULL_NAMES[originalLanguage] || originalLanguage.toUpperCase()}
                  {article.sourceName ? ` · ${article.sourceName}` : ''}
                </p>
              )}

              <h1
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`text-3xl sm:text-[2.3rem] font-semibold tracking-[-0.02em] text-ink dark:text-[#F2EFE9] mb-4 ${
                  isRtl
                    ? 'font-arabic text-right leading-[1.32]'
                    : 'font-display text-left leading-[1.14]'
                }`}
              >
                {displayTitle}
              </h1>

              {/* Minimal byline row */}
              <div
                className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-muted dark:text-[#9E988E] pb-6 mb-6 border-b border-paper-line dark:border-ink-rule ${
                  isRtl ? 'justify-end' : 'justify-start'
                }`}
              >
                <span className="font-medium text-ink-soft dark:text-[#D1CBC1]">
                  {article.sourceName || 'NeoPress'}
                </span>
                {sourceCount > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-lapis dark:text-lapis-dark font-medium tabular-nums">
                      {sourceCount} outlets
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{getReadTime(readingText)}</span>
              </div>

              {/* Hero Image */}
              {displayImage && !imageHidden && (
                <figure className="mb-8">
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-sm bg-paper-tint dark:bg-ink-charcoal">
                    <img
                      src={displayImage}
                      alt={displayTitle || 'Article photo'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      loading="eager"
                      onLoad={(e) => {
                        if (
                          !isAcceptableImageQuality(e.currentTarget, {
                            minWidth: 600,
                            minHeight: 320,
                            minRatio: 0.9,
                            maxRatio: 2.5,
                          })
                        ) {
                          setImageHidden(true);
                        }
                      }}
                      onError={() => {
                        setImageHidden(true);
                      }}
                    />
                  </div>
                </figure>
              )}

              {/* AI / Verified Summary — horizontal hairlines, zero side bars */}
              {summaryMatchesViewLang && (
                <section className="mb-9 py-6 border-y border-paper-line dark:border-ink-rule">
                  {article.isPipelineStory && (
                    <div
                      className={`flex items-center gap-1.5 mb-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-lapis dark:text-lapis-dark ${
                        isRtl ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {!localSummaryVerified && <Sparkles className="w-3.5 h-3.5" />}
                      <span>{localSummaryVerified ? 'Verified Summary' : 'AI Summary'}</span>
                    </div>
                  )}
                  <div className="space-y-4">
                    {localSummary
                      .split(/\n{2,}/)
                      .map((p) => p.trim())
                      .filter(Boolean)
                      .map((para, idx) => (
                        <p
                          key={idx}
                          dir={isRtl ? 'rtl' : 'ltr'}
                          className={`text-ink dark:text-[#EAE5DC] ${
                            isRtl ? 'font-arabic text-right' : 'font-serif'
                          } ${textSizeClass}`}
                        >
                          {para}
                        </p>
                      ))}
                  </div>
                </section>
              )}

              {/* Summary Loading */}
              {article.isPipelineStory && !summaryMatchesViewLang && summaryLoading && (
                <section className="mb-9 py-6 border-y border-paper-line dark:border-ink-rule">
                  <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.1em] font-semibold text-lapis dark:text-lapis-dark mb-4">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Preparing summary</span>
                  </div>
                  <div className="space-y-3">
                    <div className="h-3.5 shimmer-paper rounded-sm w-full" />
                    <div className="h-3.5 shimmer-paper rounded-sm w-11/12" />
                    <div className="h-3.5 shimmer-paper rounded-sm w-4/5" />
                  </div>
                </section>
              )}

              {/* Multi-paragraph Attributed Article Brief — clean horizontal rules */}
              {article.isPipelineStory &&
                !summaryMatchesViewLang &&
                !summaryLoading &&
                (previewParagraphs.length > 0 || displayExcerpt || previewLoading) && (
                  <section className="mb-9 py-6 border-y border-paper-line dark:border-ink-rule">
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 mb-4 ${
                        isRtl ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted dark:text-[#9E988E]">
                        Brief · {article.excerptSource || article.sourceName || 'Source'}
                        {previewLoading && viewLang !== originalLanguage && (
                          <span className="ml-2 normal-case tracking-normal italic font-normal text-lapis dark:text-lapis-dark">
                            Translating to {LANG_FULL_NAMES[viewLang] || viewLang.toUpperCase()}...
                          </span>
                        )}
                      </span>
                      {article.storyId && article.aiSummariesEnabled !== false && (
                        <button
                          type="button"
                          onClick={() => requestSummary({ ...article, language: viewLang })}
                          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-lapis dark:text-lapis-dark hover:underline whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Generate Summary</span>
                        </button>
                      )}
                    </div>

                    {previewParagraphs.length > 0 ? (
                      <div className="space-y-5">
                        {previewParagraphs.map((para, idx) => (
                          <p
                            key={idx}
                            dir={isRtl ? 'rtl' : 'ltr'}
                            className={`text-ink dark:text-[#EAE5DC] ${
                              isRtl ? 'font-arabic text-right' : 'font-sans'
                            } ${textSizeClass}`}
                          >
                            {para}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <>
                        {displayExcerpt && (
                          <p
                            dir={isRtl ? 'rtl' : 'ltr'}
                            className={`text-ink dark:text-[#EAE5DC] ${
                              isRtl ? 'font-arabic text-right' : 'font-sans'
                            } ${textSizeClass}`}
                          >
                            {displayExcerpt}
                          </p>
                        )}
                        {previewLoading && (
                          <div className="mt-4 space-y-2.5">
                            <div className="h-3.5 shimmer-paper rounded-sm w-full" />
                            <div className="h-3.5 shimmer-paper rounded-sm w-11/12" />
                            <div className="h-3.5 shimmer-paper rounded-sm w-4/5" />
                          </div>
                        )}
                      </>
                    )}

                    {getSafeExternalUrl(article.sourceUrl) && (
                      <div className={`mt-6 ${isRtl ? 'text-right' : 'text-left'}`}>
                        <a
                          href={getSafeExternalUrl(article.sourceUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-lapis dark:text-lapis-dark hover:underline"
                        >
                          <span>Continue reading at {article.sourceName || 'source'}</span>
                          <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </a>
                      </div>
                    )}

                    {summaryError && article.aiSummariesEnabled !== false && (
                      <p className="mt-4 flex items-center gap-1.5 text-ink-soft dark:text-[#C8C2B8] text-xs">
                        <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{summaryError}</span>
                      </p>
                    )}
                  </section>
                )}

              {/* Empty Brief Fallback */}
              {article.isPipelineStory &&
                !summaryMatchesViewLang &&
                !summaryLoading &&
                !previewLoading &&
                previewParagraphs.length === 0 &&
                !displayExcerpt && (
                  <section className="mb-9 py-6 border-y border-paper-line dark:border-ink-rule text-sm text-ink-soft dark:text-[#C8C2B8]">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-ink dark:text-[#F2EFE9]">
                          Headline &amp; original source links
                        </p>
                        {article.sourceName && (
                          <p className="mt-1 text-ink-muted dark:text-[#9E988E]">
                            Published by {article.sourceName}
                          </p>
                        )}
                        {summaryError && article.aiSummariesEnabled !== false && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs">
                            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>{summaryError}</span>
                          </p>
                        )}
                      </div>
                      {article.storyId && article.aiSummariesEnabled !== false && (
                        <button
                          type="button"
                          onClick={() => requestSummary(article)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-lapis dark:text-lapis-dark hover:underline"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{summaryError ? 'Retry Summary' : 'Generate Summary'}</span>
                        </button>
                      )}
                    </div>
                  </section>
                )}

              {/* Multi-Source Comparison OR Editorial Content */}
              {article.isPipelineStory ? (
                <section className="mb-10">
                  <h2 className="font-display text-xl font-semibold tracking-tight text-ink dark:text-[#F2EFE9] mb-4">
                    {sourceCount > 1
                      ? `Compare coverage across ${sourceCount} outlets`
                      : 'Original source'}
                  </h2>

                  {sourceCount > 0 ? (
                    <ul className="border-t border-ink/20 dark:border-ink-rule divide-y divide-paper-line dark:divide-ink-rule">
                      {sources.map((src, idx) => {
                        const safeUrl = getSafeExternalUrl(src.url);
                        if (!safeUrl) return null;
                        const srcRtl = isArabicText(src.title, src.language);
                        const langCode = src.language
                          ? LANG_BADGE_LABELS[src.language] || src.language.toUpperCase()
                          : null;
                        return (
                          <li key={`${safeUrl}-${idx}`}>
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group py-4 flex items-start justify-between gap-4 hover:text-lapis dark:hover:text-lapis-dark transition-colors"
                            >
                              <div className="min-w-0 flex-1">
                                <div
                                  className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-muted dark:text-[#9E988E] mb-1 tabular-nums ${
                                    srcRtl ? 'justify-end' : 'justify-start'
                                  }`}
                                >
                                  <span className="font-semibold text-ink-soft dark:text-[#C8C2B8]">
                                    {src.outletName || 'Source'}
                                  </span>
                                  {langCode && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="tracking-wider">{langCode}</span>
                                    </>
                                  )}
                                  {src.publishedAt && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{formatRelativeTime(src.publishedAt)}</span>
                                    </>
                                  )}
                                </div>
                                <p
                                  dir={srcRtl ? 'rtl' : 'ltr'}
                                  className={`text-[15px] font-medium leading-snug text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors ${
                                    srcRtl ? 'font-arabic text-right' : 'text-left'
                                  }`}
                                >
                                  <span className="editorial-underline">{src.title || displayTitle}</span>
                                </p>
                              </div>
                              <ExternalLink
                                className="w-4 h-4 flex-shrink-0 mt-1 text-ink-muted dark:text-[#9E988E] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors"
                                strokeWidth={1.75}
                              />
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-sm text-ink-muted dark:text-[#9E988E]">
                      No source links available.
                    </p>
                  )}
                </section>
              ) : (
                <section className="mb-10">
                  <div
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className={`${textSizeClass} text-ink dark:text-[#EAE5DC] ${
                      isRtl ? 'font-arabic text-right' : 'font-sans'
                    } whitespace-pre-wrap`}
                  >
                    {article.content || 'No content available for this article.'}
                  </div>
                </section>
              )}

              {/* Desktop Action Bar */}
              <div className="hidden sm:flex items-center justify-between py-5 border-t border-paper-line dark:border-ink-rule mb-8">
                <div className="flex items-center gap-5">
                  <button
                    type="button"
                    onClick={handleSave}
                    className={`inline-flex items-center gap-2 text-[13px] font-medium transition-colors ${
                      isSaved
                        ? 'text-lapis dark:text-lapis-dark font-semibold'
                        : 'text-ink-soft dark:text-[#C8C2B8] hover:text-ink dark:hover:text-[#F2EFE9]'
                    }`}
                  >
                    <Bookmark
                      className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`}
                      strokeWidth={1.75}
                    />
                    <span>{isSaved ? 'Saved' : 'Save'}</span>
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowShareMenu(!showShareMenu)}
                      className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-soft dark:text-[#C8C2B8] hover:text-ink dark:hover:text-[#F2EFE9] transition-colors"
                    >
                      {copied ? (
                        <Check className="w-4 h-4 text-lapis dark:text-lapis-dark" strokeWidth={2} />
                      ) : (
                        <Share2 className="w-4 h-4" strokeWidth={1.75} />
                      )}
                      <span>{copied ? 'Link copied' : 'Share'}</span>
                    </button>

                    {showShareMenu && (
                      <div className="absolute bottom-full left-0 mb-2 bg-paper-card dark:bg-ink-charcoal rounded-sm shadow-xl border border-paper-line dark:border-ink-rule py-1.5 min-w-[170px] z-20">
                        {['copy', 'whatsapp', 'twitter', 'facebook', 'linkedin'].map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => handleShare(p)}
                            className="w-full px-4 py-2 text-left hover:bg-paper-tint dark:hover:bg-ink-band text-[13px] text-ink dark:text-[#F2EFE9] capitalize transition-colors"
                          >
                            {p === 'copy' ? 'Copy direct link' : p}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <span className="text-[11px] text-ink-muted dark:text-[#9E988E]">
                  ← → to browse · Esc to close
                </span>
              </div>

              {/* Related Articles */}
              {relatedArticles.length > 0 && (
                <section className="border-t border-ink/20 dark:border-ink-rule pt-7 pb-4">
                  <h3 className="font-display text-lg font-semibold text-ink dark:text-[#F2EFE9] mb-4">
                    More in {article.category || 'News'}
                  </h3>
                  <div className="divide-y divide-paper-line dark:divide-ink-rule">
                    {relatedArticles.map((relatedArticle, idx) => {
                      const relRtl = isArabicText(
                        relatedArticle.title,
                        relatedArticle.displayLanguage || relatedArticle.language
                      );
                      return (
                        <button
                          key={normalizeArticleId(relatedArticle) || `related-${idx}`}
                          type="button"
                          onClick={() => onNavigate && onNavigate(relatedArticle)}
                          className="group w-full text-left py-4 flex items-start gap-4 transition-colors"
                        >
                          <div className="flex-1 min-w-0">
                            <h4
                              dir={relRtl ? 'rtl' : 'ltr'}
                              className={`text-[15px] font-semibold leading-snug text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors line-clamp-2 mb-1.5 ${
                                relRtl ? 'font-arabic text-right' : 'font-display text-left'
                              }`}
                            >
                              <span className="editorial-underline">
                                {relatedArticle.title || 'Untitled'}
                              </span>
                            </h4>
                            <div
                              className={`flex items-center gap-x-1.5 text-[11px] text-ink-muted dark:text-[#9E988E] tabular-nums ${
                                relRtl ? 'justify-end' : 'justify-start'
                              }`}
                            >
                              <span>{relatedArticle.sourceName || relatedArticle.category}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {formatRelativeTime(
                                  relatedArticle.publishedAt || relatedArticle.createdAt
                                )}
                              </span>
                            </div>
                          </div>
                          <img
                            src={getArticleImage(relatedArticle)}
                            alt={relatedArticle.title || 'Related article'}
                            referrerPolicy="no-referrer"
                            className="w-20 h-16 object-cover rounded-sm shrink-0 bg-paper-tint dark:bg-ink-charcoal"
                            loading="lazy"
                            onError={(e) => {
                              const fallback = getFallbackArticleImage(relatedArticle);
                              if (e.currentTarget.src !== fallback) {
                                e.currentTarget.src = fallback;
                              } else {
                                e.currentTarget.style.display = 'none';
                              }
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </article>
          </div>
        </div>

        {/* Desktop Story Stepping Footer */}
        {(prevArticle || nextArticle) && onNavigate && (
          <div className="hidden sm:flex h-12 border-t border-paper-line dark:border-ink-rule bg-paper/95 dark:bg-ink-obsidian/95 px-6 items-center justify-between gap-4 flex-shrink-0 text-[12px]">
            <button
              type="button"
              disabled={!prevArticle}
              onClick={() => prevArticle && onNavigate(prevArticle)}
              className="inline-flex items-center gap-1.5 text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark disabled:opacity-35 disabled:hover:text-ink-soft dark:disabled:hover:text-[#C8C2B8] transition-colors min-w-0 max-w-[44%]"
              title={prevArticle ? `Previous (K): ${prevArticle.title}` : undefined}
            >
              <ChevronLeft className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{prevArticle ? prevArticle.title : 'Previous'}</span>
            </button>
            <span className="text-[11px] text-ink-muted dark:text-[#8E887E] tabular-nums shrink-0">
              {currentIdx + 1} / {allArticles.length} · K / J
            </span>
            <button
              type="button"
              disabled={!nextArticle}
              onClick={() => nextArticle && onNavigate(nextArticle)}
              className="inline-flex items-center gap-1.5 text-ink-soft dark:text-[#C8C2B8] hover:text-lapis dark:hover:text-lapis-dark disabled:opacity-35 disabled:hover:text-ink-soft dark:disabled:hover:text-[#C8C2B8] transition-colors min-w-0 max-w-[44%]"
              title={nextArticle ? `Next (J): ${nextArticle.title}` : undefined}
            >
              <span className="truncate">{nextArticle ? nextArticle.title : 'Next'}</span>
              <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            </button>
          </div>
        )}

        {/* Compact Mobile Bottom Action Bar */}
        <div className="sm:hidden h-14 border-t border-paper-line dark:border-ink-rule bg-paper/95 dark:bg-ink-obsidian/95 backdrop-blur-md px-4 flex items-center justify-around flex-shrink-0">
          <button
            type="button"
            onClick={handleSave}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-w-[56px] min-h-[44px] ${
              isSaved ? 'text-lapis dark:text-lapis-dark' : 'text-ink-soft dark:text-[#C8C2B8]'
            }`}
          >
            <Bookmark className={`w-[18px] h-[18px] ${isSaved ? 'fill-current' : ''}`} strokeWidth={1.75} />
            <span>{isSaved ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleShare('copy')}
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-soft dark:text-[#C8C2B8] min-w-[56px] min-h-[44px]"
          >
            {copied ? (
              <Check className="w-[18px] h-[18px] text-lapis dark:text-lapis-dark" strokeWidth={2} />
            ) : (
              <Share2 className="w-[18px] h-[18px]" strokeWidth={1.75} />
            )}
            <span>{copied ? 'Copied' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={cycleFontSize}
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-soft dark:text-[#C8C2B8] min-w-[56px] min-h-[44px]"
          >
            <span className="font-display text-[15px] leading-5 font-semibold">Aa</span>
            <span className="uppercase">{fontSize}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ArticlePopup;