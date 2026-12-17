import mongoose from 'mongoose';
import Article from '../models/Article.js';
import Admin from '../models/Admin.js';
import { logger } from '../middleware/errorHandler.js';

const hasSameKeyPattern = (existingKey, expectedKey) => {
  const existingEntries = Object.entries(existingKey || {});
  const expectedEntries = Object.entries(expectedKey);
  return (
    existingEntries.length === expectedEntries.length &&
    existingEntries.every(
      ([key, value], index) =>
        key === expectedEntries[index][0] && value === expectedEntries[index][1]
    )
  );
};

const ensureIndexes = async (collection, indexes) => {
  let existingIndexes;
  try {
    existingIndexes = await collection.listIndexes().toArray();
  } catch (error) {
    if (error.code !== 26 && error.codeName !== 'NamespaceNotFound') {
      throw error;
    }
    existingIndexes = [];
  }

  for (const index of indexes) {
    const isTextIndex = Object.values(index.fields).includes('text');
    const exists = existingIndexes.some(
      (existingIndex) =>
        existingIndex.name === index.options.name ||
        hasSameKeyPattern(existingIndex.key, index.fields) ||
        (isTextIndex && existingIndex.textIndexVersion !== undefined)
    );

    if (exists) continue;

    await collection.createIndex(index.fields, index.options);
    existingIndexes.push({
      name: index.options.name,
      key: index.fields,
      ...(isTextIndex ? { textIndexVersion: 3 } : {})
    });
    logger.info(`Created index: ${index.options.name}`);
  }
};

export const createIndexes = async () => {
  logger.info('Ensuring database indexes...');

  const articleIndexes = [
    {
      fields: { title: 'text', content: 'text', tags: 'text' },
      options: {
        name: 'article_text_search',
        weights: { title: 10, content: 5, tags: 3 },
        default_language: 'english',
        background: true
      }
    },
    { fields: { category: 1, status: 1 }, options: { name: 'article_category_status' } },
    { fields: { region: 1, status: 1 }, options: { name: 'article_region_status' } },
    {
      fields: { category: 1, region: 1, status: 1 },
      options: { name: 'article_category_region_status' }
    },
    { fields: { createdAt: -1 }, options: { name: 'article_created_at' } },
    { fields: { publishedAt: -1 }, options: { name: 'article_published_at' } },
    {
      fields: { views: -1, likes: -1, shares: -1 },
      options: { name: 'article_engagement_metrics' }
    },
    {
      fields: { 'metadata.aiGenerated': 1 },
      options: { name: 'article_ai_generated' }
    },
    {
      fields: { 'metadata.aiProvider': 1 },
      options: { name: 'article_ai_provider' }
    },
    {
      fields: { status: 1, createdAt: -1 },
      options: { name: 'article_status_created' }
    }
  ];

  const adminIndexes = [
    {
      fields: { email: 1 },
      options: { name: 'admin_email_unique', unique: true }
    },
    { fields: { isActive: 1 }, options: { name: 'admin_is_active' } }
  ];

  await ensureIndexes(Article.collection, articleIndexes);
  await ensureIndexes(Admin.collection, adminIndexes);
  logger.info('Database indexes ensured.');
};


export const checkDatabaseHealth = async () => {
  try {
    const adminCount = await Admin.countDocuments();
    const articleCount = await Article.countDocuments();
    
    return {
      status: 'healthy',
      adminCount,
      articleCount,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    logger.error('Database health check failed:', error);
    return {
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
};


export const monitorConnection = () => {
  mongoose.connection.on('connected', () => {
    logger.info('MongoDB connected');
  });

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error:', err);
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB reconnected');
  });
};

