import jwt from "jsonwebtoken";
import { logger } from "./errorHandler.js";

export default function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: "No token provided or invalid format"
    });
  }

  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "No token provided"
    });
  }

  try {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      logger.error('JWT_SECRET is not configured');
      return res.status(500).json({
        success: false,
        message: "Server configuration error"
      });
    }

    const decoded = jwt.verify(token, jwtSecret);
    req.user = decoded;
    return next();
  } catch (error) {
    logger.warn('Invalid token attempt:', {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      error: error.message
    });

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: "Token expired"
      });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: "Invalid token"
      });
    }
    return res.status(500).json({
      success: false,
      message: "Token verification failed"
    });
  }
}

export function adminAuthMiddleware(req, res, next) {
  return authMiddleware(req, res, () => {
    if (req.user?.role !== "admin" || !req.user?.id) {
      return res.status(403).json({
        success: false,
        message: "Admin access required"
      });
    }

    return next();
  });
}

export function optionalAuthMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next();
  }

  const token = authHeader.slice(7).trim();
  const jwtSecret = process.env.JWT_SECRET;
  if (!token || !jwtSecret) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, jwtSecret);
    if (decoded.role === "admin" && decoded.id) {
      req.user = decoded;
    }
    return next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return next();
    }
    return next(error);
  }
}
