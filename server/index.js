import express from 'express';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import crypto from 'crypto';
import { createServer as createHttpServer } from 'http';
import { createServer as createHttpsServer } from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { securityHeaders, corsMiddleware } from './middleware/security.js';
import { generalLimiter } from './middleware/rateLimiter.js';
import { errorHandler, notFoundHandler, logger } from './middleware/errorHandler.js';
import { createIndexes, monitorConnection } from './utils/database.js';
import { scheduleBackgroundWarm } from './utils/translationWarmer.js';
import { ensureBootstrapAdmin } from './utils/bootstrapAdmin.js';

import newsRoutes from './routes/news.js';
import articleRoutes from './routes/articleRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import adminNewsroomRoutes from './routes/adminNewsroomRoutes.js';
import storyRoutes from './routes/storyRoutes.js';
import contactRoutes from './routes/contactRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config();

mongoose.set('bufferCommands', false);

if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV === 'production' && process.env.REQUIRE_JWT_SECRET === 'true') {
    logger.error('FATAL: JWT_SECRET is required in production when REQUIRE_JWT_SECRET=true.');
    process.exit(1);
  }
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  if (process.env.NODE_ENV === 'production') {
    logger.error('CRITICAL: JWT_SECRET is not set in production! Admin sessions will reset on restart. Configure a persistent JWT_SECRET.');
  } else {
    logger.warn('JWT_SECRET not set — generated ephemeral runtime secret.');
  }
}

const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
if (!mongoUri) {
  logger.warn('MONGODB_URI / MONGO_URI not set — running with database offline.');
}
if (!process.env.GEMINI_API_KEY) {
  logger.warn('GEMINI_API_KEY not set — AI article generation will be unavailable.');
}

logger.info('Environment Configuration:', {
  NODE_ENV: process.env.NODE_ENV,
  PORT: process.env.PORT || 3000,
  MONGODB_URI: mongoUri ? 'Set' : 'Not set',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY ? 'Set' : 'Not set',
  NEWSAPI_API_KEY: process.env.NEWSAPI_API_KEY ? 'Set' : 'Not set'
});

const app = express();
app.set('trust proxy', 1);

app.use(securityHeaders);
app.use(corsMiddleware);

app.use('/api', generalLimiter);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'NeoPress API is running',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV,
    database: mongoose.connection.readyState === 1 ? 'connected' : 'offline'
  });
});

// Log incoming requests only when explicitly enabled
if (process.env.LOG_REQUESTS === 'true') {
  app.use((req, res, next) => {
    logger.info(`${req.method} ${req.path}`);
    next();
  });
}

// Graceful offline-database fallback for MongoDB-backed API routes
const dbOfflineFallback = (req, res, next) => {
  if (mongoose.connection.readyState === 1) {
    return next();
  }
  const fullPath = req.baseUrl + req.path;
  if (req.method === 'GET') {
    if (req.baseUrl === '/api/articles') {
      return res.json({
        success: true,
        articles: [],
        count: 0,
        message: 'Database offline — showing empty list'
      });
    }
    if (req.baseUrl === '/api/stories') {
      return res.json({
        success: true,
        stories: [],
        articles: [],
        count: 0,
        source: 'rss-pipeline',
        message: 'Database offline — showing empty list'
      });
    }
    if (req.baseUrl === '/api/analytics') {
      if (req.path.startsWith('/trending')) {
        return res.json({ success: true, articles: [] });
      }
      if (req.path.startsWith('/performance')) {
        return res.json({ success: true, period: req.query.period || '7d', data: [] });
      }
      if (req.path.startsWith('/dashboard')) {
        return res.json({
          success: true,
          totalArticles: 0,
          publishedArticles: 0,
          publishedToday: 0,
          pendingReview: 0,
          totalViews: 0,
          totalLikes: 0,
          totalShares: 0,
          avgWordCount: 0,
          avgReadTime: 0,
          aiGeneratedCount: 0,
          aiGeneratedPercentage: 0,
          recentArticles: 0,
          categoryStats: [],
          aiProviderStats: [],
          topArticles: []
        });
      }
      return res.json({ success: true, data: {} });
    }
    logger.warn(`Database offline — returning 503 for ${fullPath}`);
    return res.status(503).json({
      success: false,
      message: 'Service temporarily unavailable (database offline)'
    });
  }
  return res.status(503).json({
    success: false,
    error: 'Service temporarily unavailable (database offline)',
    message: 'Database offline — please configure MONGODB_URI to enable this action'
  });
};

app.use("/api/news", newsRoutes);
app.use("/api/articles", dbOfflineFallback, articleRoutes);
app.use("/api/stories", dbOfflineFallback, storyRoutes);
app.use("/api/analytics", dbOfflineFallback, analyticsRoutes);
app.use("/api/auth", dbOfflineFallback, adminRoutes);
app.use("/api/admin", dbOfflineFallback, adminNewsroomRoutes);
app.use("/api/contact", dbOfflineFallback, contactRoutes);

// Dynamic SEO endpoints with absolute URLs matching the deployed domain
const escapeXml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const getPublicBaseUrl = (req) => {
  const configured = String(process.env.SITE_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin + parsed.pathname.replace(/\/+$/, '');
      }
    } catch {
      // Fall through to validated request host
    }
  }
  const rawProto = String(req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim().toLowerCase();
  const proto = rawProto === 'http' ? 'http' : 'https';
  const rawHost = String(req.get('host') || 'localhost').trim();
  const host = /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost) ? rawHost : 'localhost';
  return `${proto}://${host}`;
};

app.get('/robots.txt', (req, res) => {
  const baseUrl = getPublicBaseUrl(req);
  res.type('text/plain').send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /dashboard',
      'Disallow: /login',
      'Disallow: /api/',
      '',
      `Sitemap: ${baseUrl}/sitemap.xml`,
      ''
    ].join('\n')
  );
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = getPublicBaseUrl(req);
  const pages = [
    { path: '/', changefreq: 'hourly', priority: '1.0' },
    { path: '/about', changefreq: 'monthly', priority: '0.6' },
    { path: '/contact', changefreq: 'monthly', priority: '0.5' },
    { path: '/privacy', changefreq: 'yearly', priority: '0.3' },
    { path: '/terms', changefreq: 'yearly', priority: '0.3' }
  ];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map(
      (page) =>
        `  <url>\n    <loc>${escapeXml(`${baseUrl}${page.path}`)}</loc>\n    <changefreq>${page.changefreq}</changefreq>\n    <priority>${page.priority}</priority>\n  </url>`
    ),
    '</urlset>',
    ''
  ].join('\n');
  res.type('application/xml').send(xml);
});

// Serve built React frontend whenever client/build exists
const buildPath = path.join(__dirname, '../client/build');
if (fs.existsSync(buildPath)) {
  logger.info(`Serving static files from: ${buildPath}`);
  app.use(express.static(buildPath));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }
    const indexPath = path.join(buildPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    return next();
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      success: true,
      message: 'NeoPress API',
      version: '1.0.0',
      health: '/health',
      note: 'Frontend build not found at client/build. Run npm run build.'
    });
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

const HTTP_PORT = Number(process.env.PORT) || 3000;
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 5443;

let httpServer, httpsServer;

httpServer = createHttpServer(app);

try {
  const sslOptions = {
    key: fs.readFileSync(path.join(__dirname, 'ssl', 'privkey.pem')),
    cert: fs.readFileSync(path.join(__dirname, 'ssl', 'fullchain.pem')),
    ca: fs.readFileSync(path.join(__dirname, 'ssl', 'chain.pem'))
  };
  httpsServer = createHttpsServer(sslOptions, app);
  logger.info('SSL certificates loaded successfully');
} catch (error) {
  logger.debug('SSL certificates not found; starting HTTP server only.');
}

const connectDB = async () => {
  if (!mongoUri) {
    logger.warn('MongoDB not configured — running without database connection.');
    return;
  }

  try {
    logger.info('Connecting to MongoDB...');
    await mongoose.connect(mongoUri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 5000,
      retryWrites: true,
      retryReads: true,
      w: 'majority'
    });

    logger.info('✅ MongoDB connected successfully');
    await createIndexes().catch((err) =>
      logger.warn('Failed to ensure database indexes:', err.message)
    );
    await ensureBootstrapAdmin();
    monitorConnection();
    scheduleBackgroundWarm(1500);
  } catch (error) {
    logger.warn('MongoDB not connected — some features may not work:', error.message);
  }
};

const gracefulShutdown = async (signal) => {
  try {
    logger.info(`Received ${signal}. Starting graceful shutdown...`);
    await new Promise(resolve => httpServer.close(resolve));
    logger.info('HTTP server closed');

    if (httpsServer) {
      await new Promise(resolve => httpsServer.close(resolve));
      logger.info('HTTPS server closed');
    }

    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
      logger.info('MongoDB connection closed');
    }

    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown:', error);
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

const startServer = async () => {
  try {
    httpServer.listen(HTTP_PORT, '0.0.0.0', () => {
      logger.info(`HTTP Server running on http://0.0.0.0:${HTTP_PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
      logger.info(`Health check: http://localhost:${HTTP_PORT}/health`);
    });

    if (httpsServer) {
      httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
        logger.info(`HTTPS Server running on port ${HTTPS_PORT}`);
      });
    }

    connectDB();

    if (process.send) {
      process.send('ready');
    }
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

process.on('SIGUSR2', () => {
  logger.info('Received SIGUSR2 signal. Reloading app...');
  gracefulShutdown('SIGUSR2');
});

startServer();
