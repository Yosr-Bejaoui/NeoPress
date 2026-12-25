import rateLimit from 'express-rate-limit';


const windowMs = parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000;
const configuredMax = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10);
const maxRequests = Number.isFinite(configuredMax) && configuredMax >= 1000 ? configuredMax : 1000;

export const generalLimiter = rateLimit({
  windowMs,
  limit: maxRequests,
  skip: (req) =>
    req.method === 'GET' &&
    (req.path === '/health' || /^\/stories\/[^/]+\/image$/.test(req.path)),
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.',
    retryAfter: Math.ceil(windowMs / 1000)
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    const retryAfter = Math.max(
      1,
      Math.ceil(((req.rateLimit?.resetTime?.getTime?.() || Date.now() + 60000) - Date.now()) / 1000)
    );
    res.status(429).json({
      success: false,
      message: 'Too many requests from this IP, please try again later.',
      retryAfter
    });
  }
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5, 
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later.',
    retryAfter: 900
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true
});

export const articleGenerationLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, 
  max: 10, 
  message: {
    success: false,
    message: 'Rate limit exceeded. You can generate up to 10 articles every 5 minutes.',
    retryAfter: 300,
    remaining: 0
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    const retryAfter = Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000);
    res.status(429).json({
      success: false,
      message: 'Rate limit exceeded. You can generate up to 10 articles every 5 minutes.',
      retryAfter,
      remaining: req.rateLimit.remaining,
      nextReset: req.rateLimit.resetTime
    });
  }
});

export const articleEngagementLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many article engagement updates from this IP. Try again later.'
  }
});

export const loginLimiter = authLimiter;

export const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many contact messages sent from this IP. Please try again later.'
  }
});

export const translationBatchLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many translation requests. Please wait a moment and try again.'
  }
});


