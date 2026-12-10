import type { Request } from 'express';

const UUID_SEGMENT =
  /\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;

/** Collapse dynamic segments so metrics group by route shape, not raw IDs. */
export function normalizeDynamicSegments(path: string): string {
  return path.replace(UUID_SEGMENT, '/:id').replace(/\/\d+(?=\/|$)/g, '/:id');
}

/** Nest route template when available; otherwise path without query string. */
export function normalizeHttpPath(req: Request): string {
  const routePath = req.route?.path as string | undefined;
  if (routePath) {
    const base = (req.baseUrl || '').replace(/\/$/, '');
    const combined = `${base}${routePath}`.replace(/\/{2,}/g, '/');
    return combined || '/';
  }
  const raw = (req.path || req.url?.split('?')[0] || '/').trim();
  return normalizeDynamicSegments(raw || '/');
}

export function httpMetricKey(method: string, path: string): string {
  return `${method.toUpperCase()} ${path}`;
}