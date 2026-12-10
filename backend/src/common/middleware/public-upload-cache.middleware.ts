import type { Request, Response, NextFunction } from 'express';
import { isProtectedUploadPath, isPublicCacheableUploadPath } from '../media/public-upload-dirs';

const VARIANT_FILE = /\.(thumb|feed|detail)\.webp$/i;

/**
 * Cache-Control for explicitly public upload paths only.
 * Protected segments (registration docs, chat attachments, etc.) get no-store.
 */
export function publicUploadCacheMiddleware(req: Request, res: Response, next: NextFunction): void {
  const pathOnly = req.path.split('?')[0] ?? req.path;

  if (isProtectedUploadPath(pathOnly)) {
    res.setHeader('Cache-Control', 'private, no-store');
    next();
    return;
  }

  if (!isPublicCacheableUploadPath(pathOnly)) {
    next();
    return;
  }

  if (VARIANT_FILE.test(pathOnly)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
  next();
}