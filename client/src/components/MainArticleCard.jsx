import React, { useState, useEffect } from 'react';
import { Bookmark, Check, Share2 } from 'lucide-react';
import {
  getRealArticleImage,
  isAcceptableImageQuality,
  isLowQualityImageUrl,
  isValidHttpUrl,
} from '../utils/storyImages';
import { NeoPressMark } from './NeoPressMark';
import { storyService } from '../services/api';
import {
  copyTextToClipboard,
  formatRelativeTime,
  getStoryShareUrl,
  isArabicText,
  normalizeArticleId,
} from '../utils/shareUtils';

const LANG_NAMES = {
  ar: 'Arabic',
  fr: 'French',
  en: 'English',
};

const ArticleCard = ({
  article,
  variant = 'default',
  featured = false,
  compact = false,
  onArticleClick,
  isSaved = false,
  onToggleSave,
}) => {
  const mode =
    variant !== 'default' ? variant : featured ? 'featured' : compact ? 'horizontal' : 'default';

  const [imageSrc, setImageSrc] = useState(() => getRealArticleImage(article));
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const articleId = normalizeArticleId(article);
  const activeLang = article?.displayLanguage || article?.language;
  const sourceLang = article?.originalLanguage || article?.language;
  const isRtl = isArabicText(article?.title, activeLang);
  const isTranslated =
    Boolean(article?.translated) && sourceLang && activeLang && sourceLang !== activeLang;

  useEffect(() => {
    let active = true;
    const initial = getRealArticleImage(article);
    setImageFailed(false);
    setImageSrc((prev) => {
      if (prev === initial) return prev;
      setImageLoaded(false);
      return initial;
    });

    if (article?.isPipelineStory && article?.storyId && !initial) {
      storyService.getStoryImage(article.storyId).then((resolvedUrl) => {
        if (
          active &&
          resolvedUrl &&
          isValidHttpUrl(resolvedUrl) &&
          !isLowQualityImageUrl(resolvedUrl)
        ) {
          setImageSrc(resolvedUrl);
          setImageFailed(false);
        }
      });
    }

    return () => {
      active = false;
    };
  }, [
    article?.id,
    article?.storyId,
    article?.image,
    article?.isPipelineStory,
    article?.category,
    article?.region,
  ]);

  const handleImageError = () => {
    setImageFailed(true);
    setImageLoaded(true);
  };

  const handleImageLoad = (e) => {
    const thresholds =
      mode === 'lead'
        ? { minWidth: 640, minHeight: 340, minRatio: 0.95, maxRatio: 2.5 }
        : mode === 'horizontal'
          ? { minWidth: 220, minHeight: 140, minRatio: 0.7, maxRatio: 2.8 }
          : { minWidth: 420, minHeight: 220, minRatio: 0.85, maxRatio: 2.6 };
    if (!isAcceptableImageQuality(e.currentTarget, thresholds)) {
      setImageFailed(true);
    }
    setImageLoaded(true);
  };

  const handleArticleClick = () => {
    if (onArticleClick) {
      onArticleClick(article);
      return;
    }
    if (article.isNews) {
      window.open(article.url || article.link, '_blank', 'noopener,noreferrer');
    } else if (articleId) {
      window.location.href = `/?story=${encodeURIComponent(articleId)}`;
    }
  };

  const handleSaveClick = (e) => {
    e.stopPropagation();
    if (onToggleSave && articleId) {
      onToggleSave(articleId);
    }
  };

  const handleShareClick = async (e) => {
    e.stopPropagation();
    const url = getStoryShareUrl(article, article?.translated ? activeLang : undefined);
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const previewText =
    article.summary ||
    article.excerpt ||
    article.description ||
    (article.content ? `${article.content.substring(0, 220)}...` : '');
  const sourceCount =
    article.sourceCount || (Array.isArray(article.sources) ? article.sources.length : 1);
  const relativeDate = formatRelativeTime(article.publishedAt || article.createdAt);

  const kickerParts = [
    article.category || 'News',
    article.region || null,
    relativeDate || null,
  ].filter(Boolean);

  const renderMedia = (aspectClass, eager = false, extraImgClass = '') => {
    const showPlate = !imageSrc || imageFailed;
    const isSmall = mode === 'horizontal';
    return (
      <div
        className={`relative w-full ${aspectClass} overflow-hidden rounded-sm bg-paper-tint dark:bg-ink-charcoal`}
      >
        {!showPlate && !imageLoaded && <div className="absolute inset-0 shimmer-paper" />}
        {showPlate ? (
          <div className="w-full h-full flex flex-col justify-between p-3 sm:p-4 border border-paper-line dark:border-ink-rule bg-gradient-to-br from-[#F2EFE8] to-[#E9E4D9] dark:from-[#1B1A17] dark:to-[#141311]">
            <div className="flex items-center justify-between gap-2">
              <NeoPressMark
                className={
                  isSmall
                    ? 'w-4 h-4 text-ink/50 dark:text-[#E7E2D9]/50'
                    : 'w-6 h-6 text-ink/60 dark:text-[#E7E2D9]/60'
                }
                title=""
              />
              {!isSmall && article.region && (
                <span className="text-[11px] text-ink-muted dark:text-[#9E988E] truncate">
                  {article.region}
                </span>
              )}
            </div>
            <div className="mt-auto">
              <p
                className={`font-display font-medium text-ink dark:text-[#E7E2D9] leading-tight truncate ${
                  isSmall ? 'text-xs' : mode === 'lead' ? 'text-2xl sm:text-3xl' : 'text-lg'
                }`}
              >
                {article.category || 'Dispatch'}
              </p>
              {!isSmall && article.sourceName && (
                <p className="mt-0.5 text-[11px] text-ink-muted dark:text-[#9E988E] truncate">
                  {article.sourceName}
                </p>
              )}
            </div>
          </div>
        ) : (
          <img
            src={imageSrc}
            alt={article.title || 'Article photo'}
            loading={eager ? 'eager' : 'lazy'}
            referrerPolicy="no-referrer"
            onLoad={handleImageLoad}
            onError={handleImageError}
            className={`w-full h-full object-cover transition-all duration-500 ease-out group-hover:scale-[1.03] ${
              imageLoaded ? 'opacity-100' : 'opacity-0'
            } ${extraImgClass}`}
          />
        )}
      </div>
    );
  };

  const renderActions = () => (
    <div
      dir="ltr"
      className={`flex items-center gap-0.5 shrink-0 transition-opacity duration-150 ${
        isSaved || copied
          ? 'opacity-100'
          : 'opacity-100 sm:opacity-55 sm:group-hover:opacity-100 sm:focus-within:opacity-100'
      }`}
    >
      {copied && (
        <span className="text-[11px] font-medium text-lapis dark:text-lapis-dark mr-1">
          Copied
        </span>
      )}
      <button
        type="button"
        onClick={handleSaveClick}
        className={`p-1.5 rounded-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark ${
          isSaved
            ? 'text-lapis dark:text-lapis-dark'
            : 'text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9]'
        }`}
        aria-label={isSaved ? 'Remove from saved' : 'Save article'}
        title={isSaved ? 'Remove from saved' : 'Save article'}
      >
        <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        onClick={handleShareClick}
        className="p-1.5 rounded-sm text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark"
        aria-label="Copy link to article"
        title="Copy share link"
      >
        {copied ? (
          <Check className="w-4 h-4 text-lapis dark:text-lapis-dark" strokeWidth={2} />
        ) : (
          <Share2 className="w-4 h-4" strokeWidth={1.75} />
        )}
      </button>
    </div>
  );

  const renderMetaLine = () => (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-ink-muted dark:text-[#9E988E] tabular-nums"
    >
      {kickerParts.map((part, i) => (
        <React.Fragment key={`${part}-${i}`}>
          {i > 0 && <span aria-hidden="true">·</span>}
          <span className={i === 0 ? 'font-semibold text-lapis dark:text-lapis-dark' : ''}>
            {part}
          </span>
        </React.Fragment>
      ))}
    </div>
  );

  const renderByline = () => (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="flex items-center justify-between gap-3 pt-3 mt-auto border-t border-paper-line/80 dark:border-ink-rule/80"
    >
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-ink-muted dark:text-[#9E988E] min-w-0 tabular-nums">
        <span className="font-medium text-ink-soft dark:text-[#C8C2B8] truncate max-w-[160px]">
          {article.sourceName || 'NeoPress'}
        </span>
        {sourceCount > 1 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-lapis dark:text-lapis-dark font-medium shrink-0">
              {sourceCount} outlets
            </span>
          </>
        )}
        {isTranslated && (
          <>
            <span aria-hidden="true">·</span>
            <span className="italic shrink-0">
              Translated from {LANG_NAMES[sourceLang] || sourceLang.toUpperCase()}
            </span>
          </>
        )}
      </div>
      {renderActions()}
    </div>
  );

  /* LEAD: Hero story for the 8-col asymmetric Front Page spread */
  if (mode === 'lead') {
    return (
      <article
        onClick={handleArticleClick}
        className="group cursor-pointer flex flex-col"
      >
        <div className="mb-5">{renderMedia('aspect-[16/10]', true)}</div>

        <div className="mb-2.5">{renderMetaLine()}</div>

        <h1
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`text-3xl sm:text-4xl lg:text-[2.55rem] font-semibold tracking-[-0.02em] leading-[1.12] text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors mb-3.5 ${
            isRtl ? 'font-arabic text-right leading-[1.28]' : 'font-display text-left'
          }`}
        >
          <span className="editorial-underline">{article.title}</span>
        </h1>

        {previewText && (
          <p
            dir={isRtl ? 'rtl' : 'ltr'}
            className={`text-base sm:text-[1.0625rem] leading-[1.6] text-ink-soft dark:text-[#C8C2B8] line-clamp-2 max-w-[65ch] mb-5 ${
              isRtl ? 'font-arabic text-right ml-auto' : 'text-left'
            }`}
          >
            {previewText}
          </p>
        )}

        {renderByline()}
      </article>
    );
  }

  /* HORIZONTAL: Compact wire row with crisp thumbnail on the right */
  if (mode === 'horizontal') {
    return (
      <article
        onClick={handleArticleClick}
        className="group cursor-pointer py-5 border-b border-paper-line dark:border-ink-rule flex items-start gap-5"
      >
        <div className="min-w-0 flex-1 flex flex-col">
          <div className="mb-1.5">{renderMetaLine()}</div>
          <h3
            dir={isRtl ? 'rtl' : 'ltr'}
            className={`text-[1.0625rem] sm:text-lg font-semibold leading-[1.3] text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors line-clamp-2 mb-2 ${
              isRtl ? 'font-arabic text-right leading-[1.45]' : 'font-display text-left'
            }`}
          >
            <span className="editorial-underline">{article.title}</span>
          </h3>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="flex items-center justify-between gap-2 text-[12px] text-ink-muted dark:text-[#9E988E]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="truncate font-medium text-ink-soft dark:text-[#C8C2B8]">
                {article.sourceName || 'NeoPress'}
              </span>
              {sourceCount > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-lapis dark:text-lapis-dark font-medium shrink-0 tabular-nums">
                    {sourceCount} outlets
                  </span>
                </>
              )}
              {isTranslated && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="italic shrink-0 hidden sm:inline">
                    from {LANG_NAMES[sourceLang] || sourceLang.toUpperCase()}
                  </span>
                </>
              )}
            </div>
            {renderActions()}
          </div>
        </div>

        <div className="w-28 sm:w-36 shrink-0">{renderMedia('aspect-[4/3]')}</div>
      </article>
    );
  }

  /* FEATURED: Wide 2-column feature card for editorial rhythm row */
  if (mode === 'featured') {
    return (
      <article
        onClick={handleArticleClick}
        className="group cursor-pointer flex flex-col h-full"
      >
        <div className="mb-4">{renderMedia('aspect-[16/10]')}</div>
        <div className="mb-2">{renderMetaLine()}</div>
        <h3
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`text-2xl sm:text-[1.6rem] font-semibold tracking-[-0.015em] leading-[1.2] text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors line-clamp-3 mb-2.5 ${
            isRtl ? 'font-arabic text-right leading-[1.35]' : 'font-display text-left'
          }`}
        >
          <span className="editorial-underline">{article.title}</span>
        </h3>
        {previewText && (
          <p
            dir={isRtl ? 'rtl' : 'ltr'}
            className={`text-[15px] leading-[1.58] text-ink-soft dark:text-[#C8C2B8] line-clamp-2 mb-4 ${
              isRtl ? 'font-arabic text-right' : 'text-left'
            }`}
          >
            {previewText}
          </p>
        )}
        {renderByline()}
      </article>
    );
  }

  /* DEFAULT: Clean pill-free editorial grid card */
  return (
    <article
      onClick={handleArticleClick}
      className="group cursor-pointer flex flex-col h-full"
    >
      <div className="mb-3.5">{renderMedia('aspect-[16/10]')}</div>

      <div className="mb-2">{renderMetaLine()}</div>

      <h3
        dir={isRtl ? 'rtl' : 'ltr'}
        className={`text-[1.2rem] font-semibold tracking-[-0.01em] leading-[1.28] text-ink dark:text-[#F2EFE9] group-hover:text-lapis dark:group-hover:text-lapis-dark transition-colors line-clamp-3 mb-2.5 ${
          isRtl ? 'font-arabic text-right leading-[1.42]' : 'font-display text-left'
        }`}
      >
        <span className="editorial-underline">{article.title}</span>
      </h3>

      {previewText && (
        <p
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`text-[14px] leading-[1.58] text-ink-soft dark:text-[#C8C2B8] line-clamp-2 mb-4 ${
            isRtl ? 'font-arabic text-right' : 'text-left'
          }`}
        >
          {previewText}
        </p>
      )}

      {renderByline()}
    </article>
  );
};

export default ArticleCard;