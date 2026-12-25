import helmet from 'helmet';
import cors from 'cors';

const parseOriginList = (raw) =>
  String(raw || '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean)
    .map((item) => {
      try {
        return new URL(item).origin;
      } catch {
        return null;
      }
    })
    .filter(Boolean);

const getAllowedOrigins = () => {
  const configured = parseOriginList(process.env.CORS_ORIGIN);
  const appUrlOrigins = parseOriginList(process.env.APP_URL);
  const devDefaults =
    process.env.NODE_ENV === 'production'
      ? []
      : [
          'http://localhost:3000',
          'http://localhost:3001',
          'http://localhost:5173',
          'http://127.0.0.1:3000',
          'http://127.0.0.1:3001'
        ];
  return new Set([...configured, ...appUrlOrigins, ...devDefaults]);
};

const getFrameAncestors = () => {
  const configured = String(process.env.ALLOWED_FRAME_ANCESTORS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (configured.length > 0) {
    return configured;
  }
  return process.env.NODE_ENV === 'production'
    ? ["'self'"]
    : ["'self'", 'https://aistudio.google.com', 'https://*.google.com'];
};

export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:', 'http:'],
      connectSrc: ["'self'", 'https:'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: getFrameAncestors()
    }
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  frameguard: false,
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  }
});

const isDevLocalhostOrigin = (parsedOrigin) => {
  if (process.env.NODE_ENV === 'production') {
    return false;
  }
  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    return false;
  }
  return parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1';
};

export const corsOptionsDelegate = (req, callback) => {
  const origin = req.header('Origin');

  // Allow non-browser requests and same-origin requests without an Origin header
  if (!origin) {
    return callback(null, { origin: false });
  }

  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    const err = new Error('Not allowed by CORS');
    err.statusCode = 403;
    return callback(err);
  }

  const normalizedOrigin = parsedOrigin.origin;
  const requestHost = req.get('host');
  const isSameOrigin = Boolean(requestHost && parsedOrigin.host === requestHost);
  const allowedOrigins = getAllowedOrigins();

  if (isSameOrigin || allowedOrigins.has(normalizedOrigin) || isDevLocalhostOrigin(parsedOrigin)) {
    return callback(null, {
      origin: true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
      optionsSuccessStatus: 200
    });
  }

  const err = new Error('Not allowed by CORS');
  err.statusCode = 403;
  return callback(err);
};

export const corsMiddleware = cors(corsOptionsDelegate);


