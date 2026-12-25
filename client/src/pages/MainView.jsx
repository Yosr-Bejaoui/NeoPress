import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  ArrowUp,
  Bookmark,
  Compass,
  Newspaper,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';

import Header from '../components/MainHeader';
import DailyBriefStrip from '../components/DailyBriefStrip';
import MultiSourceSpotlight from '../components/MultiSourceSpotlight';
import ArticleCard from '../components/MainArticleCard';
import {
  ArticleCardSkeleton,
  ArticleGridSkeleton,
  FrontPageSkeleton,
} from '../components/LoadingSkeleton';
import Footer from '../components/Footer';
import ArticlePopup from '../components/ArticlePopup';
import { articleService, storyService, extractArticleList, searchService } from '../services/api';
import {
  normalizeArticleId,
  readSavedArticleIds,
  readUserPrefs,
  toggleSavedArticleId,
  writeUserPrefs,
  formatRelativeTime,
} from '../utils/shareUtils';

const debounce = (func, wait) => {
  let timeout;
  return function executedFunction(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

const LANGUAGE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'ar', label: 'العربية' },
  { value: 'fr', label: 'FR' },
  { value: 'en', label: 'EN' },
];

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All Topics' },
  { value: 'politics', label: 'Politics' },
  { value: 'economy', label: 'Economy' },
  { value: 'tech', label: 'Tech' },
  { value: 'sport', label: 'Sports' },
  { value: 'health', label: 'Health' },
  { value: 'news', label: 'General' },
];

const TIMEFRAME_OPTIONS = [
  { value: 'all', label: 'Any time' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
];

const mapRegionToBackend = (region) => {
  const regionMap = {
    local: 'Local',
    national: 'National',
    tunisia: 'Tunisia',
    mena: 'MENA',
    europe: 'Europe',
    asia: 'Asia',
    africa: 'Africa',
    'north-america': 'North America',
    'south-america': 'South America',
    australia: 'Australia & Oceania',
    international: 'International',
    world: 'World',
  };
  return regionMap[region] || 'International';
};

const mapCategoryToBackend = (category) => {
  const categoryMap = {
    tech: 'Technology',
    health: 'Health & Wellness',
    business: 'Business & Finance',
    economy: 'Business & Finance',
    politics: 'Politics',
    sport: 'Sports',
    sports: 'Sports',
    news: 'News',
  };
  return categoryMap[category] || category;
};

const MainView = () => {
  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const initialPrefs = useMemo(() => readUserPrefs(), []);

  const [allArticles, setAllArticles] = useState([]);
  const [filteredArticles, setFilteredArticles] = useState([]);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  const [searchQuery, setSearchQuery] = useState(() => initialParams.get('q') || '');
  const [searchOpen, setSearchOpen] = useState(() => Boolean(initialParams.get('q')));
  const searchInputRef = useRef(null);

  const [selectedCategory, setSelectedCategory] = useState(
    () => initialParams.get('category') || 'all'
  );
  const [selectedRegion, setSelectedRegion] = useState(
    () => initialParams.get('region') || initialPrefs.region || 'all'
  );
  const [selectedLanguage, setSelectedLanguage] = useState(
    () => initialParams.get('lang') || initialPrefs.language || 'en'
  );
  const [nativeOnly, setNativeOnly] = useState(false);
  const [totalAvailable, setTotalAvailable] = useState(0);
  const [isTranslating, setIsTranslating] = useState(false);
  const [selectedTimeframe, setSelectedTimeframe] = useState('all');
  const [multiSourceOnly, setMultiSourceOnly] = useState(false);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState(() => readSavedArticleIds());
  const [savedStories, setSavedStories] = useState([]);
  const [savedLoading, setSavedLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const initialPageSize = 14;
  const loadStep = 12;
  const [visibleCount, setVisibleCount] = useState(initialPageSize);
  const loadMoreRef = useRef(null);
  const attemptedTranslationsRef = useRef(new Set());
  const translationRunIdRef = useRef(0);

  const [selectedArticle, setSelectedArticle] = useState(null);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [pendingStoryId, setPendingStoryId] = useState(() => initialParams.get('story') || null);
  const readerHistoryActiveRef = useRef(false);

  // Persist reader region/language preferences
  useEffect(() => {
    writeUserPrefs({ region: selectedRegion, language: selectedLanguage });
  }, [selectedRegion, selectedLanguage]);

  // Global "/" shortcut to open search, "Escape" to close search drawer
  useEffect(() => {
    const onKeyDown = (e) => {
      if (isPopupOpen) return;
      const tag = (e.target && e.target.tagName) || '';
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === '/' && !isTyping && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 20);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isPopupOpen, searchOpen]);

  const handleOpenSearch = useCallback(() => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => searchInputRef.current?.focus(), 40);
      }
      return next;
    });
  }, []);

  const handleSelectNav = useCallback((section) => {
    setShowSavedOnly(false);
    if (section === 'multi') {
      setSelectedRegion('all');
      setMultiSourceOnly(true);
    } else {
      setMultiSourceOnly(false);
      setSelectedRegion(section);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const mergeFeedItems = (editorialItems = [], pipelineItems = []) => {
    const combined = [...editorialItems, ...pipelineItems];
    combined.sort((a, b) => {
      const timeA = new Date(a.publishedAt || a.createdAt || 0).getTime();
      const timeB = new Date(b.publishedAt || b.createdAt || 0).getTime();
      return timeB - timeA;
    });
    return combined;
  };

  const fetchFeed = useCallback(
    async (queryTerm = '') => {
      try {
        setLoading(true);
        setError(null);

        const activeCategory =
          selectedCategory !== 'All' && selectedCategory !== 'all'
            ? mapCategoryToBackend(selectedCategory)
            : undefined;
        const activeRegion =
          selectedRegion !== 'all' ? mapRegionToBackend(selectedRegion) : undefined;
        const activeLang = selectedLanguage !== 'all' ? selectedLanguage : undefined;
        const trimmed = String(queryTerm || '').trim();

        const [articleRes, storyRes] = await Promise.allSettled([
          trimmed.length >= 2
            ? searchService.searchArticles(trimmed, {
                category: activeCategory,
                region: activeRegion,
                status: 'published',
              })
            : articleService.getArticles({
                status: 'published',
                sort: '-createdAt',
                category: activeCategory,
                region: activeRegion,
              }),
          storyService.getStories({
            ...(trimmed.length >= 2 ? { q: trimmed } : {}),
            category:
              selectedCategory !== 'All' && selectedCategory !== 'all'
                ? selectedCategory
                : undefined,
            region: selectedRegion !== 'all' ? selectedRegion : undefined,
            lang: activeLang,
            nativeOnly: Boolean(activeLang && nativeOnly),
            limit: 500,
          }),
        ]);

        const articles =
          articleRes.status === 'fulfilled' ? extractArticleList(articleRes.value) || [] : [];
        const stories =
          storyRes.status === 'fulfilled' ? extractArticleList(storyRes.value) || [] : [];

        if (storyRes.status === 'fulfilled') {
          if (storyRes.value?.lastUpdatedAt) {
            setLastUpdatedAt(storyRes.value.lastUpdatedAt);
          }
          const avail = Number(storyRes.value?.totalAvailable);
          setTotalAvailable(
            Number.isFinite(avail) ? avail + articles.length : articles.length + stories.length
          );
        }

        if (articleRes.status === 'rejected' && storyRes.status === 'rejected') {
          throw new Error(
            articleRes.reason?.message || storyRes.reason?.message || 'Failed to load feed'
          );
        }

        const merged = mergeFeedItems(articles, stories);
        setAllArticles(merged);
      } catch (err) {
        setError(err.message || 'Failed to load articles');
      } finally {
        setLoading(false);
      }
    },
    [selectedCategory, selectedRegion, selectedLanguage, nativeOnly]
  );

  const debouncedFetch = useMemo(() => debounce((q) => fetchFeed(q), 300), [fetchFeed]);

  useEffect(() => {
    if (searchQuery && searchQuery.trim().length >= 2) {
      debouncedFetch(searchQuery);
    } else {
      fetchFeed('');
    }
  }, [searchQuery, fetchFeed, debouncedFetch]);

  // Load bookmarked stories across ALL regions/topics/ages when Saved Reading List is open
  useEffect(() => {
    if (!showSavedOnly) return;
    if (savedIds.length === 0) {
      setSavedStories([]);
      setSavedLoading(false);
      return;
    }

    let cancelled = false;
    setSavedLoading(true);
    storyService
      .getStoriesByIds(savedIds, selectedLanguage)
      .then((fetched) => {
        if (cancelled) return;
        const byId = new Map();
        for (const item of allArticles) {
          const id = normalizeArticleId(item);
          if (id && savedIds.includes(id)) {
            byId.set(id, item);
          }
        }
        for (const item of fetched || []) {
          const id = normalizeArticleId(item);
          if (id) {
            // Prefer freshly fetched story if missing from allArticles or language matches better
            if (!byId.has(id) || selectedLanguage !== 'all') {
              byId.set(id, item);
            }
          }
        }
        const ordered = savedIds.map((id) => byId.get(id)).filter(Boolean);
        setSavedStories(ordered);
      })
      .finally(() => {
        if (!cancelled) setSavedLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [showSavedOnly, savedIds, selectedLanguage, allArticles]);

  // Open direct shareable ?story=<id> URL — fetch by ID if outside the loaded feed window
  useEffect(() => {
    if (!pendingStoryId || loading) return;
    const match = allArticles.find(
      (a) => normalizeArticleId(a) === pendingStoryId || a.storyId === pendingStoryId
    );
    if (match) {
      setSelectedArticle(match);
      setIsPopupOpen(true);
      setPendingStoryId(null);
      return;
    }

    let cancelled = false;
    storyService.getStoriesByIds([pendingStoryId], selectedLanguage).then((found) => {
      if (cancelled) return;
      if (found && found[0]) {
        setSelectedArticle(found[0]);
        setIsPopupOpen(true);
      }
      setPendingStoryId(null);
    });

    return () => {
      cancelled = true;
    };
  }, [pendingStoryId, loading, allArticles, selectedLanguage]);

  // Sync filters & active story ID to URL for shareable links
  useEffect(() => {
    const params = new URLSearchParams();
    if (searchQuery) params.set('q', searchQuery);
    if (selectedCategory && selectedCategory !== 'all' && selectedCategory !== 'All') {
      params.set('category', selectedCategory);
    }
    if (selectedRegion && selectedRegion !== 'all') params.set('region', selectedRegion);
    if (selectedLanguage && selectedLanguage !== 'all') params.set('lang', selectedLanguage);
    if (isPopupOpen && selectedArticle) {
      const id = normalizeArticleId(selectedArticle);
      if (id) params.set('story', String(id));
    } else if (pendingStoryId) {
      params.set('story', String(pendingStoryId));
    }
    const qs = params.toString();
    const newUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (newUrl !== currentUrl) {
      window.history.replaceState(window.history.state, '', newUrl);
    }
  }, [searchQuery, selectedCategory, selectedRegion, selectedLanguage, isPopupOpen, selectedArticle, pendingStoryId]);

  // Close ArticlePopup when user presses browser Back button
  useEffect(() => {
    const handlePopState = () => {
      if (readerHistoryActiveRef.current) {
        readerHistoryActiveRef.current = false;
        setIsPopupOpen(false);
        setSelectedArticle(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Apply client-side filters (including Saved, Timeframe, Multi-source)
  useEffect(() => {
    if (showSavedOnly) {
      // Saved Reading List shows ALL bookmarked stories regardless of active region/topic/search filters
      setFilteredArticles(savedStories.filter((a) => savedIds.includes(normalizeArticleId(a))));
      return;
    }

    let filtered = allArticles;

    if (selectedCategory && selectedCategory !== 'All' && selectedCategory !== 'all') {
      const catKey = selectedCategory.toLowerCase();
      const backendCat = mapCategoryToBackend(catKey).toLowerCase();
      filtered = filtered.filter(
        (a) =>
          String(a.topicCategory || '').toLowerCase() === catKey ||
          String(a.category || '').toLowerCase() === backendCat ||
          String(a.rawCategory || '').toLowerCase() === catKey
      );
    }

    if (selectedRegion && selectedRegion !== 'all') {
      const backendReg = mapRegionToBackend(selectedRegion).toLowerCase();
      filtered = filtered.filter(
        (a) =>
          String(a.region || '').toLowerCase() === backendReg ||
          String(a.rawRegion || '').toLowerCase() === selectedRegion.toLowerCase()
      );
    }

    if (selectedLanguage && selectedLanguage !== 'all' && nativeOnly) {
      filtered = filtered.filter(
        (a) =>
          (a.originalLanguage || a.language) === selectedLanguage ||
          (Array.isArray(a.languages) && a.languages.includes(selectedLanguage))
      );
    }

    if (selectedTimeframe !== 'all') {
      const now = Date.now();
      const maxAgeMs =
        selectedTimeframe === 'today' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
      const liveMatches = filtered.filter((a) => {
        const ts = new Date(a.publishedAt || a.createdAt || 0).getTime();
        return Number.isFinite(ts) && now - ts <= maxAgeMs;
      });
      if (liveMatches.length > 0) {
        filtered = liveMatches;
      } else {
        const anchorTs = filtered.reduce((max, a) => {
          const ts = new Date(a.publishedAt || a.createdAt || 0).getTime();
          return Number.isFinite(ts) && ts > max ? ts : max;
        }, 0);
        if (anchorTs > 0) {
          filtered = filtered.filter((a) => {
            const ts = new Date(a.publishedAt || a.createdAt || 0).getTime();
            return Number.isFinite(ts) && anchorTs - ts <= maxAgeMs;
          });
        } else {
          filtered = [];
        }
      }
    }

    if (multiSourceOnly) {
      filtered = filtered.filter(
        (a) => (a.sourceCount || (Array.isArray(a.sources) ? a.sources.length : 1)) > 1
      );
    }

    const trimmedQuery = searchQuery ? searchQuery.trim().toLowerCase() : '';
    if (trimmedQuery && trimmedQuery.length < 2) {
      filtered = filtered.filter(
        (a) =>
          (a.title && a.title.toLowerCase().includes(trimmedQuery)) ||
          (a.originalTitle && a.originalTitle.toLowerCase().includes(trimmedQuery)) ||
          (a.content && a.content.toLowerCase().includes(trimmedQuery)) ||
          (a.summary && a.summary.toLowerCase().includes(trimmedQuery)) ||
          (a.excerpt && a.excerpt.toLowerCase().includes(trimmedQuery)) ||
          (a.originalExcerpt && a.originalExcerpt.toLowerCase().includes(trimmedQuery)) ||
          (a.category && a.category.toLowerCase().includes(trimmedQuery)) ||
          (a.region && a.region.toLowerCase().includes(trimmedQuery)) ||
          (a.sourceName && a.sourceName.toLowerCase().includes(trimmedQuery)) ||
          (Array.isArray(a.sources) &&
            a.sources.some((s) => s?.title && s.title.toLowerCase().includes(trimmedQuery)))
      );
    }

    setFilteredArticles(filtered);
  }, [
    allArticles,
    savedStories,
    showSavedOnly,
    savedIds,
    selectedCategory,
    selectedRegion,
    selectedLanguage,
    nativeOnly,
    selectedTimeframe,
    multiSourceOnly,
    searchQuery,
  ]);

  useEffect(() => {
    setVisibleCount(initialPageSize);
  }, [
    showSavedOnly,
    selectedCategory,
    selectedRegion,
    selectedLanguage,
    nativeOnly,
    selectedTimeframe,
    multiSourceOnly,
    searchQuery,
  ]);

  useEffect(() => {
    if (!loadMoreRef.current) return;
    const total = Math.max(0, filteredArticles.length - 1);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && visibleCount < total) {
          setVisibleCount((prev) => Math.min(prev + loadStep, total));
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [visibleCount, filteredArticles.length]);

  const dailyTopFive = useMemo(() => {
    if (showSavedOnly || searchQuery.trim()) return [];
    const leadId = filteredArticles.length > 0 ? normalizeArticleId(filteredArticles[0]) : null;
    const basePool = (filteredArticles.length >= 6 ? filteredArticles : allArticles).filter(
      (item) => !leadId || normalizeArticleId(item) !== leadId
    );
    if (basePool.length === 0) return [];

    const getTs = (item) => {
      const t = new Date(item?.publishedAt || item?.createdAt || 0).getTime();
      return Number.isFinite(t) ? t : 0;
    };
    const freshestTs = basePool.reduce((max, item) => Math.max(max, getTs(item)), 0);
    const DAY_MS = 24 * 60 * 60 * 1000;

    // Anchor Daily Brief to the latest 24h edition so old stories never hog top slots
    let freshPool = freshestTs
      ? basePool.filter((item) => freshestTs - getTs(item) <= DAY_MS)
      : basePool;
    if (freshPool.length < 5 && freshestTs) {
      freshPool = basePool.filter((item) => freshestTs - getTs(item) <= 2 * DAY_MS);
    }
    if (freshPool.length < 5) {
      freshPool = basePool;
    }

    return [...freshPool]
      .sort((a, b) => {
        const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;
        const srcDiff = (b.sourceCount || 1) - (a.sourceCount || 1);
        if (srcDiff !== 0) return srcDiff;
        return getTs(b) - getTs(a);
      })
      .slice(0, 5);
  }, [filteredArticles, allArticles, showSavedOnly, searchQuery]);

  const multiSourceStories = useMemo(() => {
    return [...allArticles]
      .filter((a) => (a.sourceCount || (Array.isArray(a.sources) ? a.sources.length : 1)) > 1)
      .sort((a, b) => {
        const srcDiff = (b.sourceCount || 1) - (a.sourceCount || 1);
        if (srcDiff !== 0) return srcDiff;
        const timeA = new Date(a.publishedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.publishedAt || b.createdAt || 0).getTime();
        return timeB - timeA;
      });
  }, [allArticles]);

  const handleToggleSave = useCallback((articleId) => {
    const { ids } = toggleSavedArticleId(articleId);
    setSavedIds(ids);
  }, []);

  const handleStoryUpdated = useCallback((articleId, patch) => {
    if (!articleId || !patch) return;
    setAllArticles((prev) =>
      prev.map((item) => (item.id === articleId ? { ...item, ...patch } : item))
    );
    setSavedStories((prev) =>
      prev.map((item) => (item.id === articleId ? { ...item, ...patch } : item))
    );
    setSelectedArticle((prev) => (prev && prev.id === articleId ? { ...prev, ...patch } : prev));
  }, []);

  const openArticle = (article) => {
    if (!article) return;
    if (!readerHistoryActiveRef.current) {
      const id = normalizeArticleId(article);
      const params = new URLSearchParams(window.location.search);
      if (id) params.set('story', String(id));
      const qs = params.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
      window.history.pushState({ neopressReader: true, storyId: id || null }, '', nextUrl);
      readerHistoryActiveRef.current = true;
    }
    setSelectedArticle(article);
    setIsPopupOpen(true);
  };

  const closeArticle = () => {
    const hadHistoryEntry = readerHistoryActiveRef.current;
    readerHistoryActiveRef.current = false;
    setIsPopupOpen(false);
    setSelectedArticle(null);
    if (hadHistoryEntry) {
      window.history.back();
    }
  };

  // Fast on-demand translation of ONLY visible cards + lookahead page (server pre-warms the rest)
  useEffect(() => {
    if (selectedLanguage === 'all' || nativeOnly || loading || allArticles.length === 0) {
      setIsTranslating(false);
      return;
    }

    const runId = ++translationRunIdRef.current;
    let cancelled = false;

    const getKey = (item) => item?.storyId || item?.id;
    const needsTranslation = (item) => {
      if (!item || !item.isPipelineStory) return false;
      const key = getKey(item);
      if (!key || attemptedTranslationsRef.current.has(`${key}:${selectedLanguage}`)) return false;

      const titleStr = String(item.title || '');
      const excerptStr = String(item.excerpt || '');
      const hasArabicLeft =
        /[\u0600-\u06FF]{2,}/.test(titleStr) || /[\u0600-\u06FF]{2,}/.test(excerptStr);
      const missingArabic =
        selectedLanguage === 'ar' &&
        !/[\u0600-\u06FF]/.test(titleStr) &&
        /[A-Za-z]{4,}/.test(titleStr);

      if (selectedLanguage !== 'ar' && hasArabicLeft) return true;
      if (missingArabic) return true;

      const origLang = item.originalLanguage || item.language;
      if (!origLang || origLang === selectedLanguage) return false;
      const origTitleStr = String(item.originalTitle || '').trim();
      const looksUnchanged =
        origTitleStr.length >= 20 &&
        origTitleStr.split(/\s+/).length >= 3 &&
        titleStr.trim().toLowerCase() === origTitleStr.toLowerCase();
      if (looksUnchanged) return true;
      return !(item.translated && item.displayLanguage === selectedLanguage);
    };

    const prioritized = [];
    const seen = new Set();
    const pushItem = (item) => {
      const key = getKey(item);
      if (!key || seen.has(key) || !needsTranslation(item)) return;
      seen.add(key);
      prioritized.push(item);
    };

    dailyTopFive.forEach(pushItem);
    multiSourceStories.slice(0, 3).forEach(pushItem);
    filteredArticles.slice(0, visibleCount + 13).forEach(pushItem);

    if (prioritized.length === 0) {
      setIsTranslating(false);
      return;
    }

    const batch = prioritized.slice(0, 50);
    batch.forEach((item) => {
      attemptedTranslationsRef.current.add(`${getKey(item)}:${selectedLanguage}`);
    });

    (async () => {
      setIsTranslating(true);
      try {
        const translations = await storyService.translateBatch(batch, selectedLanguage);
        if (cancelled || translationRunIdRef.current !== runId) return;

        const keys = Object.keys(translations || {});
        if (keys.length > 0) {
          const applyTr = (item) => {
            const key = item.storyId || item.id;
            const tr = key ? translations[key] : null;
            if (!tr) return item;
            return {
              ...item,
              originalTitle: item.originalTitle || item.title,
              originalExcerpt:
                item.originalExcerpt !== undefined ? item.originalExcerpt : item.excerpt,
              originalLanguage: item.originalLanguage || item.language,
              title: tr.title || item.title,
              excerpt: tr.excerpt || item.excerpt,
              displayLanguage: tr.displayLanguage || selectedLanguage,
              translated: tr.translated === true,
            };
          };
          setAllArticles((prev) => prev.map(applyTr));
          setSavedStories((prev) => prev.map(applyTr));
          setSelectedArticle((prev) => (prev ? applyTr(prev) : prev));
        }
      } finally {
        if (!cancelled && translationRunIdRef.current === runId) {
          setIsTranslating(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    selectedLanguage,
    nativeOnly,
    loading,
    allArticles.length,
    filteredArticles.length,
    visibleCount,
    selectedCategory,
    selectedRegion,
    multiSourceOnly,
    selectedTimeframe,
    searchQuery,
    showSavedOnly,
  ]);

  const resetAllFilters = () => {
    setSelectedCategory('all');
    setSelectedRegion('all');
    setSelectedLanguage('all');
    setNativeOnly(false);
    setSelectedTimeframe('all');
    setMultiSourceOnly(false);
    setShowSavedOnly(false);
    setSearchQuery('');
    setSearchOpen(false);
  };

  const [showBackToTop, setShowBackToTop] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 600);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const hasFilters =
    showSavedOnly ||
    Boolean(searchQuery.trim()) ||
    selectedCategory !== 'all' ||
    selectedRegion !== 'all' ||
    selectedLanguage !== 'all' ||
    selectedTimeframe !== 'all' ||
    multiSourceOnly;

  const isFrontPageMode = !showSavedOnly && !searchQuery.trim();
  const leadArticle = isFrontPageMode && filteredArticles.length > 0 ? filteredArticles[0] : null;
  const remainingArticles = isFrontPageMode ? filteredArticles.slice(1) : filteredArticles;
  const displayArticles = remainingArticles.slice(0, visibleCount);

  // Editorial rhythm slices (Front Page)
  const featurePair = isFrontPageMode ? displayArticles.slice(0, 2) : [];
  const primaryGrid = isFrontPageMode ? displayArticles.slice(2, 8) : displayArticles;
  const wireList = isFrontPageMode ? displayArticles.slice(8, 14) : [];
  const trailingGrid = isFrontPageMode ? displayArticles.slice(14) : [];

  const renderGridCard = (article, keyPrefix, index) => {
    const id = normalizeArticleId(article);
    return (
      <ArticleCard
        key={id || `${keyPrefix}-${index}`}
        article={article}
        onArticleClick={openArticle}
        isSaved={id ? savedIds.includes(id) : false}
        onToggleSave={handleToggleSave}
      />
    );
  };

  const scrollToBrief = () => {
    setShowSavedOnly(false);
    setSearchOpen(false);
    setSearchQuery('');
    setTimeout(() => {
      const el = document.getElementById('daily-brief');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  if (error) {
    return (
      <div className="min-h-screen bg-paper dark:bg-ink-obsidian flex items-center justify-center px-4">
        <div className="text-center max-w-md w-full py-12 px-8 border border-paper-line dark:border-ink-rule rounded-sm bg-paper-card dark:bg-ink-charcoal">
          <p className="text-[11px] uppercase tracking-[0.14em] text-lapis dark:text-lapis-dark font-semibold mb-2">
            Connection interrupted
          </p>
          <h2 className="font-display text-2xl font-semibold text-ink dark:text-[#F2EFE9] mb-2">
            Unable to Load the Edition
          </h2>
          <p className="text-ink-muted dark:text-[#9E988E] mb-6 text-sm">{error}</p>
          <button
            type="button"
            onClick={() => fetchFeed(searchQuery)}
            className="bg-ink dark:bg-[#F2EFE9] text-paper dark:text-ink-obsidian px-6 py-2.5 rounded-sm hover:opacity-90 transition-opacity font-medium text-sm"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="min-h-screen bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] transition-colors pb-16 sm:pb-0">
        <Header
          savedCount={savedIds.length}
          showSavedOnly={showSavedOnly}
          onToggleSaved={() => setShowSavedOnly((prev) => !prev)}
          onLogoClick={resetAllFilters}
          selectedRegion={selectedRegion}
          multiSourceOnly={multiSourceOnly}
          onSelectNav={handleSelectNav}
          onOpenSearch={handleOpenSearch}
        />

        {/* Expandable Search Drawer */}
        {searchOpen && (
          <div className="border-b border-paper-line dark:border-ink-rule bg-paper-tint/70 dark:bg-ink-band transition-colors">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center gap-3">
              <Search className="w-4 h-4 text-ink-muted dark:text-[#9E988E] shrink-0" strokeWidth={1.75} />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Tunisia, World, topics, or outlets in AR, FR, or EN..."
                aria-label="Search stories"
                className="flex-1 bg-transparent text-sm sm:text-[15px] text-ink dark:text-[#F2EFE9] placeholder:text-ink-muted dark:placeholder:text-[#8E887E] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-medium text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9] whitespace-nowrap"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1 text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9]"
                aria-label="Close search"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        )}

        {/* Slim Editorial Topic & Language Rail */}
        <div className="border-b border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-6 gap-y-2 py-2.5">
              {/* Left: Scrollable Topic Tabs */}
              <div
                className="flex items-center gap-5 overflow-x-auto no-scrollbar max-w-full"
                role="tablist"
                aria-label="Filter by topic"
              >
                {CATEGORY_OPTIONS.map((opt) => {
                  const isActive = selectedCategory === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setShowSavedOnly(false);
                        setSelectedCategory(opt.value);
                      }}
                      className={`relative py-1 text-[13px] whitespace-nowrap shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark rounded-sm ${
                        isActive
                          ? 'text-lapis dark:text-lapis-dark font-semibold'
                          : 'text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9] font-medium'
                      }`}
                    >
                      {opt.label}
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 -bottom-[2px] h-[1.5px] bg-lapis dark:bg-lapis-dark"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Right: Compact Trilingual Switcher + Timeframe + Status */}
              <div className="flex items-center gap-3 sm:gap-4 text-[12px] shrink-0 overflow-x-auto no-scrollbar max-w-full">
                <div
                  className="inline-flex items-center border border-paper-line dark:border-ink-rule rounded-sm overflow-hidden shrink-0"
                  role="group"
                  aria-label="Reading language"
                >
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const isActive = selectedLanguage === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setSelectedLanguage(opt.value);
                          if (opt.value === 'all') setNativeOnly(false);
                        }}
                        className={`px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                          isActive
                            ? 'bg-ink dark:bg-[#F2EFE9] text-paper dark:text-ink-obsidian'
                            : 'text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {selectedLanguage !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setNativeOnly((prev) => !prev)}
                    className={`text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                      nativeOnly
                        ? 'text-lapis dark:text-lapis-dark underline underline-offset-4 font-semibold'
                        : 'text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9]'
                    }`}
                    title="Show only stories originally published in this language"
                  >
                    Original only
                  </button>
                )}

                <select
                  value={selectedTimeframe}
                  onChange={(e) => setSelectedTimeframe(e.target.value)}
                  aria-label="Filter by timeframe"
                  className="bg-transparent text-[12px] font-medium text-ink-soft dark:text-[#C8C2B8] focus:outline-none cursor-pointer pr-1 shrink-0"
                >
                  {TIMEFRAME_OPTIONS.map((opt) => {
                    let label = opt.label;
                    if (opt.value === 'today' && allArticles.length > 0) {
                      const freshestTs = allArticles.reduce((max, a) => {
                        const ts = new Date(a.publishedAt || a.createdAt || 0).getTime();
                        return Number.isFinite(ts) && ts > max ? ts : max;
                      }, 0);
                      if (freshestTs > 0 && Date.now() - freshestTs > 24 * 60 * 60 * 1000) {
                        const shortDate = new Date(freshestTs).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        });
                        label = `Latest day (${shortDate})`;
                      }
                    }
                    return (
                      <option
                        key={opt.value}
                        value={opt.value}
                        className="bg-paper dark:bg-ink-charcoal"
                      >
                        {label}
                      </option>
                    );
                  })}
                </select>

                <div className="hidden md:flex items-center gap-2 text-[11px] text-ink-muted dark:text-[#9E988E] tabular-nums shrink-0 pl-2 border-l border-paper-line dark:border-ink-rule">
                  {isTranslating ? (
                    <span className="text-lapis dark:text-lapis-dark font-medium whitespace-nowrap">
                      Translating {selectedLanguage.toUpperCase()}...
                    </span>
                  ) : (
                    <>
                      {!loading && (
                        <span className="whitespace-nowrap">
                          {filteredArticles.length}
                          {totalAvailable > allArticles.length && !hasFilters
                            ? ` / ${totalAvailable}`
                            : ''}{' '}
                          stories
                        </span>
                      )}
                      {lastUpdatedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">
                            {formatRelativeTime(lastUpdatedAt)}
                          </span>
                        </>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => fetchFeed(searchQuery)}
                    className="p-1 text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9] transition-colors"
                    aria-label="Refresh feed"
                    title="Refresh feed"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                      strokeWidth={1.75}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile Region Quick Tabs (keeps masthead slim while staying navigable) */}
            <div className="flex md:hidden items-center gap-5 overflow-x-auto no-scrollbar text-[13px] border-t border-paper-line/70 dark:border-ink-rule/70">
              {[
                { value: 'all', label: 'Front Page' },
                { value: 'tunisia', label: 'Tunisia' },
                { value: 'world', label: 'World' },
                { value: 'multi', label: 'Multi-Source' },
              ].map((item) => {
                const activeNav = showSavedOnly
                  ? 'saved'
                  : multiSourceOnly
                    ? 'multi'
                    : selectedRegion;
                const isActive = activeNav === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => handleSelectNav(item.value)}
                    className={`relative py-2.5 whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'text-ink dark:text-[#F2EFE9] font-semibold'
                        : 'text-ink-muted dark:text-[#9E988E]'
                    }`}
                  >
                    {item.label}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-lapis dark:bg-lapis-dark"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Main Editorial Canvas */}
        <main className="pt-8 sm:pt-10 pb-16">
          {/* Active Saved / Search Banner */}
          {showSavedOnly && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-8">
              <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-ink dark:border-[#F2EFE9]">
                <div>
                  <p className="text-[12px] text-lapis dark:text-lapis-dark font-semibold mb-1">
                    Personal Archive
                  </p>
                  <h1 className="font-display text-3xl font-semibold text-ink dark:text-[#F2EFE9]">
                    Saved Reading List{' '}
                    <span className="text-ink-muted dark:text-[#9E988E] font-normal tabular-nums text-2xl">
                      ({filteredArticles.length})
                    </span>
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSavedOnly(false)}
                  className="text-[13px] font-medium text-lapis dark:text-lapis-dark hover:underline whitespace-nowrap"
                >
                  Back to front page
                </button>
              </div>
            </div>
          )}

          {!showSavedOnly && searchQuery.trim() && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-8">
              <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-ink dark:border-[#F2EFE9]">
                <div>
                  <p className="text-[12px] text-lapis dark:text-lapis-dark font-semibold mb-1">
                    Search Results
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink dark:text-[#F2EFE9]">
                    “{searchQuery.trim()}”{' '}
                    <span className="text-ink-muted dark:text-[#9E988E] font-normal tabular-nums text-xl">
                      ({filteredArticles.length})
                    </span>
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[13px] font-medium text-lapis dark:text-lapis-dark hover:underline whitespace-nowrap"
                >
                  Clear search
                </button>
              </div>
            </div>
          )}

          {/* Front Page Asymmetric Spread: 8-col Lead + 4-col Daily Brief */}
          {isFrontPageMode && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              {!loading && allArticles.length > 0 && (() => {
                const editionTs = allArticles.reduce((max, a) => {
                  const t = new Date(a.publishedAt || a.createdAt || 0).getTime();
                  return Number.isFinite(t) && t > max ? t : max;
                }, 0);
                const editionDate = new Date(editionTs || Date.now()).toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                });
                const editionLabel = multiSourceOnly
                  ? 'Multi-Source Edition'
                  : selectedRegion === 'tunisia'
                    ? 'Tunisia Edition'
                    : selectedRegion === 'world'
                      ? 'World Edition'
                      : 'Front Page · Tunisia & World';
                const langLabel =
                  selectedLanguage === 'ar'
                    ? 'Arabic'
                    : selectedLanguage === 'fr'
                      ? 'French'
                      : selectedLanguage === 'en'
                        ? 'English'
                        : 'All languages';
                const storyCount = totalAvailable || filteredArticles.length;
                const isEditionStale =
                  editionTs > 0 && Date.now() - editionTs > 12 * 60 * 60 * 1000;
                return (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-3.5 mb-7 border-b border-ink/80 dark:border-[#F2EFE9]/70 text-[12px] text-ink-muted dark:text-[#9E988E]">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span className="font-display text-[13px] font-medium text-ink dark:text-[#F2EFE9]">
                        {editionDate}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{editionLabel}</span>
                      {isEditionStale && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-ink-soft dark:text-[#B8B2A8]">
                            Latest feed update {formatRelativeTime(editionTs)}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-x-2 tabular-nums">
                      <span>{langLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{storyCount} stories</span>
                    </div>
                  </div>
                );
              })()}
              {loading ? (
                <FrontPageSkeleton />
              ) : leadArticle ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 pb-12 border-b border-paper-line dark:border-ink-rule">
                  <div className="lg:col-span-8">
                    <ArticleCard
                      article={leadArticle}
                      variant="lead"
                      onArticleClick={openArticle}
                      isSaved={savedIds.includes(normalizeArticleId(leadArticle))}
                      onToggleSave={handleToggleSave}
                    />
                  </div>
                  <div className="lg:col-span-4 lg:border-l lg:border-paper-line dark:lg:border-ink-rule lg:pl-8">
                    <DailyBriefStrip
                      stories={dailyTopFive}
                      loading={loading}
                      onArticleClick={openArticle}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Full-Width Multi-Source Spotlight Band */}
          {isFrontPageMode && !multiSourceOnly && !loading && multiSourceStories.length > 0 && (
            <MultiSourceSpotlight
              stories={multiSourceStories}
              onArticleClick={openArticle}
              onViewAll={() => handleSelectNav('multi')}
            />
          )}

          {/* Editorial Rhythm Grid & Wire */}
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {((loading && !isFrontPageMode) ||
              (showSavedOnly && savedLoading && filteredArticles.length === 0)) && (
              <ArticleGridSkeleton count={6} />
            )}

            {/* Active Filter Reset Bar (subtle, zero boxes) */}
            {!loading && isFrontPageMode && displayArticles.length > 0 && (
              <div className="flex items-baseline justify-between gap-4 pb-3 mb-8 mt-4 border-b border-ink dark:border-[#F2EFE9]">
                <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-ink dark:text-[#F2EFE9]">
                  {multiSourceOnly
                    ? 'Multi-Source Coverage'
                    : selectedRegion === 'tunisia'
                      ? 'Tunisia Dispatches'
                      : selectedRegion === 'world'
                        ? 'World Dispatches'
                        : 'Latest Dispatches'}
                </h2>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-[12px] font-medium text-lapis dark:text-lapis-dark hover:underline whitespace-nowrap"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            )}

            {/* Feature Pair (2-col wide cards) */}
            {!loading && isFrontPageMode && featurePair.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10 pb-12 mb-12 border-b border-paper-line dark:border-ink-rule">
                {featurePair.map((article, idx) => {
                  const id = normalizeArticleId(article);
                  return (
                    <ArticleCard
                      key={id || `feature-${idx}`}
                      article={article}
                      variant="featured"
                      onArticleClick={openArticle}
                      isSaved={id ? savedIds.includes(id) : false}
                      onToggleSave={handleToggleSave}
                    />
                  );
                })}
              </div>
            )}

            {/* Primary 3-col Editorial Grid */}
            {!loading && primaryGrid.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                {primaryGrid.map((article, idx) => renderGridCard(article, 'grid', idx))}
              </div>
            )}

            {/* Compact Wire List (2-col horizontal rhythm break) */}
            {!loading && isFrontPageMode && wireList.length > 0 && (
              <section className="mt-14 pt-10 border-t border-ink/20 dark:border-ink-rule">
                <div className="flex items-baseline justify-between mb-2">
                  <h2 className="font-display text-lg font-semibold text-ink dark:text-[#F2EFE9]">
                    From the Wire
                  </h2>
                  <span className="text-[11px] uppercase tracking-[0.12em] text-ink-muted dark:text-[#9E988E]">
                    Quick Reads
                  </span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12">
                  {wireList.map((article, idx) => {
                    const id = normalizeArticleId(article);
                    return (
                      <ArticleCard
                        key={id || `wire-${idx}`}
                        article={article}
                        variant="horizontal"
                        onArticleClick={openArticle}
                        isSaved={id ? savedIds.includes(id) : false}
                        onToggleSave={handleToggleSave}
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {/* Trailing 3-col Grid (infinite scroll continuation) */}
            {!loading && isFrontPageMode && trailingGrid.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12 mt-14 pt-12 border-t border-paper-line dark:border-ink-rule">
                {trailingGrid.map((article, idx) => renderGridCard(article, 'more', idx))}
              </div>
            )}

            {/* Loading sentinel */}
            {!loading && visibleCount < remainingArticles.length && (
              <div ref={loadMoreRef} className="mt-12 pt-8 border-t border-paper-line dark:border-ink-rule">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
                  <ArticleCardSkeleton />
                  <ArticleCardSkeleton />
                  <ArticleCardSkeleton />
                </div>
              </div>
            )}

            {/* Empty State */}
            {!loading && !(showSavedOnly && savedLoading) && filteredArticles.length === 0 && (
              <div className="text-center py-20 max-w-md mx-auto">
                <Bookmark
                  className="w-8 h-8 text-ink-muted dark:text-[#9E988E] mx-auto mb-4"
                  strokeWidth={1.5}
                />
                <h3 className="font-display text-2xl font-semibold text-ink dark:text-[#F2EFE9] mb-2">
                  {showSavedOnly
                    ? 'Your reading list is empty'
                    : hasFilters
                      ? 'No matching stories'
                      : 'No articles yet'}
                </h3>
                <p className="text-ink-muted dark:text-[#9E988E] mb-6 text-sm leading-relaxed">
                  {showSavedOnly
                    ? 'Tap the bookmark icon on any story or inside the reading room to keep it here for later.'
                    : hasFilters
                      ? 'Try clearing a filter or broadening your search query.'
                      : 'Check back soon for fresh dispatches.'}
                </p>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="bg-ink dark:bg-[#F2EFE9] text-paper dark:text-ink-obsidian px-6 py-2.5 rounded-sm text-sm font-medium hover:opacity-90 transition-opacity"
                >
                  {showSavedOnly ? 'Browse Front Page' : 'Reset Filters'}
                </button>
              </div>
            )}
          </div>
        </main>

        <Footer />
      </div>

      {/* Sleek Mobile Bottom Navigation Bar */}
      <nav
        className="sm:hidden fixed bottom-0 inset-x-0 h-14 bg-paper/95 dark:bg-ink-obsidian/95 backdrop-blur-md border-t border-paper-line dark:border-ink-rule z-40 flex items-center justify-around px-2"
        aria-label="Mobile navigation"
      >
        <button
          type="button"
          onClick={() => {
            setShowSavedOnly(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-w-[60px] min-h-[44px] ${
            !showSavedOnly && !searchOpen
              ? 'text-lapis dark:text-lapis-dark'
              : 'text-ink-muted dark:text-[#9E988E]'
          }`}
        >
          <Newspaper className="w-[18px] h-[18px]" strokeWidth={1.75} />
          <span>Feed</span>
        </button>

        <button
          type="button"
          onClick={scrollToBrief}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-muted dark:text-[#9E988E] min-w-[60px] min-h-[44px]"
        >
          <Compass className="w-[18px] h-[18px]" strokeWidth={1.75} />
          <span>Brief</span>
        </button>

        <button
          type="button"
          onClick={() => setShowSavedOnly((prev) => !prev)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-w-[60px] min-h-[44px] ${
            showSavedOnly
              ? 'text-lapis dark:text-lapis-dark'
              : 'text-ink-muted dark:text-[#9E988E]'
          }`}
        >
          <Bookmark
            className={`w-[18px] h-[18px] ${showSavedOnly ? 'fill-current' : ''}`}
            strokeWidth={1.75}
          />
          <span>Saved</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSearchOpen(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setTimeout(() => searchInputRef.current?.focus(), 120);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-w-[60px] min-h-[44px] ${
            searchOpen ? 'text-lapis dark:text-lapis-dark' : 'text-ink-muted dark:text-[#9E988E]'
          }`}
        >
          <Search className="w-[18px] h-[18px]" strokeWidth={1.75} />
          <span>Search</span>
        </button>
      </nav>

      {/* Reading Room Modal */}
      {isPopupOpen && selectedArticle && (
        <ArticlePopup
          article={selectedArticle}
          onClose={closeArticle}
          onNavigate={(next) => setSelectedArticle(next)}
          allArticles={allArticles}
          isOpen={isPopupOpen}
          onStoryUpdated={handleStoryUpdated}
          isSaved={savedIds.includes(normalizeArticleId(selectedArticle))}
          onToggleSave={handleToggleSave}
          preferredLanguage={selectedLanguage}
        />
      )}

      {/* Subtle Back to Top */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-20 sm:bottom-6 right-5 sm:right-6 w-10 h-10 rounded-full bg-ink dark:bg-[#F2EFE9] text-paper dark:text-ink-obsidian shadow-md hover:opacity-90 transition-opacity flex items-center justify-center z-30"
          aria-label="Back to top"
        >
          <ArrowUp className="w-4 h-4" strokeWidth={2} />
        </button>
      )}
    </>
  );
};

export default MainView;
