import axios from 'axios';

const getApiBaseUrl = () => {
  const configured = process.env.REACT_APP_API_URL;
  if (!configured) {
    return '/api';
  }
  if (typeof window !== 'undefined') {
    const pointsToLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(configured);
    if (pointsToLocalhost) {
      try {
        if (new URL(configured).origin !== window.location.origin) {
          return '/api';
        }
      } catch {
        return '/api';
      }
    }
  }
  return configured;
};

const api = axios.create({
  baseURL: getApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json'
  },
});

api.interceptors.request.use(
  (config) => {
    const pathOnly = config.url?.split('?')[0] || '';
    const isPublicStoryRoute = /^\/stories(\/|$)/.test(pathOnly);
    const isPublicArticleRead =
      (String(config.method || 'get').toLowerCase() === 'get' &&
        ['/articles', '/articles/search'].includes(pathOnly)) ||
      isPublicStoryRoute;
    if (isPublicArticleRead) {
      if (typeof config.headers.delete === 'function') {
        config.headers.delete('Authorization');
      } else {
        delete config.headers.Authorization;
        delete config.headers.authorization;
      }
      return config;
    }

    const token = localStorage.getItem('authToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const errorCode = error.response?.data?.errorCode;
    const status = error.response?.status;
    const reqUrl = String(error.config?.url || '');
    const isAuthLogin = reqUrl.includes('/auth/login');
    if (errorCode !== 'GEMINI_KEY_ERROR' && !(isAuthLogin && (status === 400 || status === 401))) {
      console.error('API Error:', error.response?.data || error.message);
    }
    if ((status === 401 || status === 403) && !isAuthLogin) {
      if (status === 401) {
        try { localStorage.removeItem('authToken'); } catch {}
      }
      if (typeof window !== 'undefined') {
        const path = window.location.pathname.toLowerCase();
        const isAdminArea = path.startsWith('/admin') || path.startsWith('/dashboard');
        if (isAdminArea && status === 401) {
          window.location.replace('/login');
        }
      }
    }
    return Promise.reject(error);
  }
);

export const extractArticleList = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.articles)) return payload.articles;
  if (Array.isArray(payload?.data?.articles)) return payload.data.articles;
  if (Array.isArray(payload?.data)) return payload.data;
  return null;
};

const buildArticleQueryParams = (params = {}) => ({
  ...(params.status && params.status !== 'all' && { status: params.status }),
  ...(params.category && params.category !== 'All' && { category: params.category }),
  ...(params.region && params.region !== 'all' && { region: params.region }),
  ...(params.limit && { limit: params.limit }),
  ...(params.sort && { sort: params.sort })
});

const requestArticles = async (endpoint, params) => {
  try {
    const response = await api.get(endpoint, {
      params: buildArticleQueryParams(params)
    });
    return response.data;
  } catch (error) {
    throw new Error(error.response?.data?.message || 'Failed to fetch articles');
  }
};

export const articleService = {
  getArticles: (params = {}) => requestArticles('/articles', params),

  getAdminArticles: (params = {}) => requestArticles('/articles/admin', params),

  getArticleById: async (id) => {
    try {
      const response = await api.get(`/articles/${id}`);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch article');
    }
  },

  getArticlesByRegion: async (region, params = {}) => {
    try {
      const response = await api.get(`/articles/region/${region}`, { params });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch articles by region');
    }
  },

  createArticle: async (articleData) => {
    try {
      const response = await api.post('/articles', articleData);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to create article');
    }
  },

  updateArticle: async (id, articleData) => {
    try {
      const response = await api.put(`/articles/${id}`, articleData);
      return response.data;
    } catch (error) {
      console.error('❌ API Error in updateArticle:', {
        message: error.message,
        status: error.response?.status,
        data: error.response?.data,
        errors: error.response?.data?.errors
      });
      
      // Extract detailed error message
      let errorMessage = 'Failed to update article';
      if (error.response?.data?.errors && Array.isArray(error.response.data.errors)) {
        const errorDetails = error.response.data.errors.map(e => `${e.field}: ${e.message}`).join(', ');
        errorMessage = `Validation failed: ${errorDetails}`;
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      throw new Error(errorMessage);
    }
  },

  deleteArticle: async (id) => {
    try {
      const response = await api.delete(`/articles/${id}`);
      return response.data;
    } catch (error) {
      console.error('API Error in deleteArticle:', error.response?.data || error.message);
      throw new Error(error.response?.data?.message || 'Failed to delete article');
    }
  },

  generateArticle: async (generationData) => {
    try {
      const response = await api.post('/articles/generate', generationData);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to generate article');
    }
  },

  regenerateArticle: async (id, regenerationData) => {
    try {
      const response = await api.put(`/articles/${id}/regenerate`, regenerationData);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to regenerate article');
    }
  },

  incrementViews: async (id) => {
    try {
      const response = await api.patch(`/articles/${id}/views`);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to increment views');
    }
  },

  updateEngagement: async (id, type, value = 1) => {
    try {
      const response = await api.patch(`/articles/${id}/engagement`, { type, value });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to update engagement');
    }
  },

  approveArticle: async (id) => {
    try {
      const response = await api.patch(`/articles/${id}/status`, { status: 'published' });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to approve article');
    }
  },

  rejectArticle: async (id) => {
    try {
      const response = await api.patch(`/articles/${id}/status`, { status: 'rejected' });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to reject article');
    }
  }
};


export const newsService = {
  getTunisiaNews: async (limit = 100) => {
    try {
      const response = await api.get('/news', { params: { pageSize: limit } });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch Tunisia news');
    }
  },

  getNewsByCategory: async (category, limit = 100) => {
    try {
      const response = await api.get(`/news/category/${category}`, { params: { pageSize: limit } });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch category news');
    }
  },

  searchNews: async (searchParams) => {
    try {
      const response = await api.get('/news/search', { params: searchParams });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to search news');
    }
  },

  getMenaNews: async (limit = 100) => {
    try {
      const response = await api.get('/news/mena', { params: { pageSize: limit } });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch MENA news');
    }
  },

  getPopularNews: async () => {
    try {
      const response = await api.get('/news/popular');
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch popular news');
    }
  },

  getWorldNews: async () => {
    try {
      const response = await api.get('/news/world');
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch world news');
    }
  }
};


export const analyticsService = {
  getDashboardStats: async () => {
    try {
      const response = await api.get('/analytics/dashboard');
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch dashboard statistics');
    }
  },

  getArticleAnalytics: async (articleId) => {
    try {
      const response = await api.get(`/analytics/articles/${articleId}`);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch article analytics');
    }
  },

  getTrendingArticles: async (limit = 10) => {
    try {
      const response = await api.get('/analytics/trending', { params: { limit } });
      return response.data?.articles || response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch trending articles');
    }
  },

  getCategoryAnalytics: async (category) => {
    try {
      const response = await api.get(`/analytics/category/${category}`);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch category analytics');
    }
  },

  getPerformanceOverTime: async (period = '7d') => {
    try {
      const response = await api.get('/analytics/performance', { params: { period } });
      const payload = response.data;
      if (Array.isArray(payload?.data)) {
        return payload.data.map((d) => Number(d?.views) || 0);
      }
      return payload;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch performance data');
    }
  }
};


export const searchService = {
  searchArticles: async (query, filters = {}) => {
    try {
      const response = await api.get('/articles/search', { 
        params: { q: query, ...filters } 
      });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to search articles');
    }
  },

  getArticlesByCategory: async (category) => {
    try {
      const response = await api.get('/articles/category', { params: { category } });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch articles by category');
    }
  },

  getTrendingArticles: async (limit = 10) => {
    try {
      const response = await api.get('/analytics/trending', { params: { limit } });
      return response.data.articles || response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch trending articles');
    }
  }
};


const storyImageCache = new Map();
const MAX_CONCURRENT_IMAGE_FETCHES = 4;
let activeImageFetches = 0;
const imageFetchQueue = [];

const runNextImageFetch = () => {
  while (activeImageFetches < MAX_CONCURRENT_IMAGE_FETCHES && imageFetchQueue.length > 0) {
    const task = imageFetchQueue.shift();
    activeImageFetches += 1;
    task()
      .finally(() => {
        activeImageFetches -= 1;
        runNextImageFetch();
      });
  }
};

const storyPreviewCache = new Map();

export const storyService = {
  getStories: async (params = {}) => {
    try {
      const response = await api.get('/stories', {
        params: {
          ...(params.region && params.region !== 'all' && { region: params.region }),
          ...(params.category && params.category !== 'All' && params.category !== 'all' && { category: params.category }),
          ...(params.q && { q: params.q }),
          ...(params.lang && params.lang !== 'all' && { lang: params.lang }),
          ...(params.nativeOnly && { nativeOnly: 'true' }),
          limit: params.limit || 500
        }
      });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to fetch RSS pipeline stories');
    }
  },

  getStoryImage: (storyId) => {
    if (!storyId) return Promise.resolve(null);
    if (storyImageCache.has(storyId)) {
      return storyImageCache.get(storyId);
    }

    const promise = new Promise((resolve) => {
      const execute = async () => {
        try {
          const response = await api.get(`/stories/${storyId}/image`);
          const url = response.data?.imageUrl || null;
          resolve(url);
        } catch {
          resolve(null);
        }
      };
      imageFetchQueue.push(execute);
      runNextImageFetch();
    });

    storyImageCache.set(storyId, promise);
    return promise;
  },

  getStoryPreview: (storyId, lang) => {
    if (!storyId) {
      return Promise.resolve({
        imageUrl: null,
        title: '',
        originalTitle: '',
        description: '',
        paragraphs: [],
        displayLanguage: null,
        originalLanguage: null,
        translated: false
      });
    }
    const normalizedLang = lang && ['ar', 'fr', 'en'].includes(String(lang).toLowerCase())
      ? String(lang).toLowerCase()
      : null;
    const cacheKey = `${storyId}:${normalizedLang || 'orig'}`;
    if (storyPreviewCache.has(cacheKey)) {
      return storyPreviewCache.get(cacheKey);
    }

    const promise = api
      .get(`/stories/${storyId}/preview`, {
        params: normalizedLang ? { lang: normalizedLang } : undefined
      })
      .then((response) => ({
        imageUrl: response.data?.imageUrl || null,
        title: response.data?.title || '',
        originalTitle: response.data?.originalTitle || '',
        description: response.data?.description || '',
        paragraphs: Array.isArray(response.data?.paragraphs) ? response.data.paragraphs : [],
        displayLanguage: response.data?.displayLanguage || null,
        originalLanguage: response.data?.originalLanguage || null,
        translated: response.data?.translated === true
      }))
      .catch(() => ({
        imageUrl: null,
        title: '',
        originalTitle: '',
        description: '',
        paragraphs: [],
        displayLanguage: null,
        originalLanguage: null,
        translated: false
      }));

    storyPreviewCache.set(cacheKey, promise);
    return promise;
  },

  translateBatch: async (items, targetLang) => {
    if (!Array.isArray(items) || items.length === 0 || !targetLang) {
      return {};
    }
    try {
      const response = await api.post('/stories/translate-batch', {
        targetLang,
        items: items.slice(0, 50).map((item) => ({
          id: item.id,
          storyId: item.storyId || null
        }))
      });
      return response.data?.translations || {};
    } catch {
      return {};
    }
  },

  getStoriesByIds: async (ids, lang) => {
    if (!Array.isArray(ids) || ids.length === 0) {
      return [];
    }
    try {
      const response = await api.post('/stories/by-ids', {
        ids: ids.slice(0, 100),
        ...(lang && lang !== 'all' ? { lang } : {})
      });
      return Array.isArray(response.data?.stories) ? response.data.stories : [];
    } catch {
      return [];
    }
  },

  summarizeStory: async (storyId, language) => {
    if (!storyId) {
      throw new Error('This headline is not yet grouped into a story for summarization.');
    }
    try {
      const response = await api.post(`/stories/${storyId}/summarize`, {
        ...(language ? { language } : {})
      });
      return response.data;
    } catch (error) {
      const err = new Error(
        error.response?.data?.message || 'Failed to generate AI summary. Please try again.'
      );
      err.code = error.response?.data?.errorCode || null;
      throw err;
    }
  }
};


export const authService = {
  login: async (credentials) => {
    const identifier = credentials.email || credentials.username || credentials.identifier;
    const payload = {
      identifier,
      email: credentials.email ?? identifier,
      username: credentials.username ?? identifier,
      password: credentials.password
    };

    const response = await api.post('/auth/login', payload);
    const token = response.data?.token || response.data?.data?.token || response.data?.accessToken;
    const user = response.data?.user || response.data?.data?.user || null;

    if (token) {
      try {
        localStorage.setItem('authToken', token);
      } catch {}
    }

    return { token, user };
  },

  logout: () => {
    try { localStorage.removeItem('authToken'); } catch {}
  },

  register: async ({ fullName, email, password }) => {
    try {
      const response = await api.post('/auth/register', { fullName, email, password });
      return response.data;
    } catch (error) {
      const validationMsg = Array.isArray(error.response?.data?.errors) && error.response.data.errors.length
        ? error.response.data.errors.map(e => e.message).join(', ')
        : null;
      throw new Error(validationMsg || error.response?.data?.message || 'Failed to create admin');
    }
  },

  me: async () => {
    try {
      const response = await api.get('/auth/me');
      return response.data?.user || response.data?.data?.user || response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to verify session');
    }
  },

  listAdmins: async () => {
    try {
      const response = await api.get('/auth/admins');
      return Array.isArray(response.data?.admins) ? response.data.admins : [];
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to load administrators');
    }
  },

  updateAdminStatus: async (id, isActive) => {
    try {
      const response = await api.patch(`/auth/admins/${id}/status`, { isActive });
      return response.data?.user || response.data?.admin || null;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to update admin status');
    }
  },

  deleteAdmin: async (id) => {
    try {
      const response = await api.delete(`/auth/admins/${id}`);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to delete admin');
    }
  }
};


export const adminService = {
  getOverview: async () => {
    try {
      const response = await api.get('/admin/overview');
      return response.data?.overview || null;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to load newsroom overview');
    }
  },

  getStories: async (params = {}) => {
    try {
      const response = await api.get('/admin/stories', {
        params: {
          ...(params.page && { page: params.page }),
          ...(params.limit && { limit: params.limit }),
          ...(params.q && { q: params.q }),
          ...(params.region && params.region !== 'all' && { region: params.region }),
          ...(params.category && params.category !== 'all' && { category: params.category }),
          ...(params.language && params.language !== 'all' && { language: params.language }),
          ...(params.status && params.status !== 'all' && { status: params.status }),
          ...(params.image && params.image !== 'all' && { image: params.image }),
          ...(params.multiSource && { multiSource: 'true' })
        }
      });
      return {
        stories: Array.isArray(response.data?.stories) ? response.data.stories : [],
        pagination: response.data?.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 }
      };
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to load stories');
    }
  },

  getStoryDetail: async (id) => {
    try {
      const response = await api.get(`/admin/stories/${id}`);
      return {
        story: response.data?.story || null,
        translations: response.data?.translations || {},
        feedItems: Array.isArray(response.data?.feedItems) ? response.data.feedItems : []
      };
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to load story details');
    }
  },

  updateStory: async (id, updates) => {
    try {
      const response = await api.patch(`/admin/stories/${id}`, updates);
      return response.data?.story || null;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to update story');
    }
  },

  updateStoryTranslation: async (id, lang, payload) => {
    try {
      const response = await api.patch(`/admin/stories/${id}/translations/${lang}`, payload);
      return response.data?.translation || null;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to save translation');
    }
  },

  retranslateStory: async (id, lang) => {
    try {
      const response = await api.post(`/admin/stories/${id}/retranslate`, { lang });
      return response.data?.translation || null;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to re-translate story');
    }
  },

  unlinkFeedItem: async (storyId, itemId) => {
    try {
      const response = await api.delete(`/admin/stories/${storyId}/items/${itemId}`);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to unlink source item');
    }
  },

  bulkUpdateStories: async (ids, action, value) => {
    try {
      const response = await api.post('/admin/stories/bulk', {
        ids,
        action,
        ...(value !== undefined ? { value } : {})
      });
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Bulk action failed');
    }
  },

  deleteStory: async (id) => {
    try {
      const response = await api.delete(`/admin/stories/${id}`);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to delete story');
    }
  },

  getSources: async () => {
    try {
      const response = await api.get('/admin/sources');
      return Array.isArray(response.data?.sources) ? response.data.sources : [];
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to load sources');
    }
  },

  createSource: async (payload) => {
    try {
      const response = await api.post('/admin/sources', payload);
      return response.data?.source || null;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to add source');
    }
  },

  updateSource: async (id, updates) => {
    try {
      const response = await api.patch(`/admin/sources/${id}`, updates);
      return response.data?.source || null;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to update source');
    }
  },

  deleteSource: async (id) => {
    try {
      const response = await api.delete(`/admin/sources/${id}`);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to delete source');
    }
  },

  warmTranslations: async () => {
    try {
      const response = await api.post('/admin/translations/warm');
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to start translation warm-up');
    }
  }
};

export const contactService = {
  submit: async ({ name, email, message, website = '' }) => {
    try {
      const response = await api.post('/contact', { name, email, message, website });
      return response.data;
    } catch (error) {
      const apiMsg =
        error.response?.data?.errors?.[0]?.message ||
        error.response?.data?.message ||
        'Could not send your message right now. Please try again later.';
      throw new Error(apiMsg);
    }
  },

  list: async (status = 'all') => {
    try {
      const params = status && status !== 'all' ? { status } : undefined;
      const response = await api.get('/contact', { params });
      return Array.isArray(response.data?.messages) ? response.data.messages : [];
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to load messages');
    }
  },

  updateStatus: async (id, status) => {
    try {
      const response = await api.patch(`/contact/${id}`, { status });
      return response.data?.message || null;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Failed to update message status');
    }
  }
};

export default api;