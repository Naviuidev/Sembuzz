import * as os from 'node:os';

/**
 * Prisma 5.x MySQL pool settings are encoded on DATABASE_URL query params
 * (see https://www.prisma.io/docs/orm/overview/databases/connection-pool).
 */

export type PrismaMysqlUrlParams = {
  connectionLimit: number | null;
  poolTimeoutSec: number | null;
  connectTimeoutSec: number | null;
};

export type PrismaDatabaseUrlAuditLine = {
  level: 'warn' | 'log';
  message: string;
};

/** Upper bound for a single Nest process on a 4 GB VPS (do not raise without DB headroom math). */
export const RECOMMENDED_MAX_CONNECTION_LIMIT_PER_PROCESS = 8;

/**
 * Documented production default for Hostinger remote MySQL + single PM2 worker.
 * See docs/performance/DATABASE_OPTIMIZATION.md §3.3.
 */
export const RECOMMENDED_PRODUCTION_CONNECTION_LIMIT = 3;

export function parsePrismaMysqlUrlParams(databaseUrl: string | undefined): PrismaMysqlUrlParams | null {
  if (!databaseUrl?.trim()) return null;
  try {
    const parsed = new URL(databaseUrl);
    const readInt = (key: string): number | null => {
      const raw = parsed.searchParams.get(key);
      if (raw == null || raw === '') return null;
      const n = Number.parseInt(raw, 10);
      return Number.isFinite(n) ? n : null;
    };
    return {
      connectionLimit: readInt('connection_limit'),
      poolTimeoutSec: readInt('pool_timeout'),
      connectTimeoutSec: readInt('connect_timeout'),
    };
  } catch {
    return null;
  }
}

export function estimatePrismaDefaultConnectionLimit(): number {
  const cpus = Math.max(1, os.cpus().length);
  return cpus * 2 + 1;
}

export function formatDatabaseUrlForLog(databaseUrl: string | undefined): string {
  if (!databaseUrl?.trim()) return '(missing DATABASE_URL)';
  try {
    const parsed = new URL(databaseUrl);
    const safe = `${parsed.protocol}//${parsed.username ? '***@' : ''}${parsed.host}${parsed.pathname}`;
    const keys = [...parsed.searchParams.keys()].sort();
    const qs = keys.length ? `?${keys.join('&')}` : '';
    return `${safe}${qs}`;
  } catch {
    return '(invalid DATABASE_URL)';
  }
}

export function auditPrismaDatabaseUrl(options: {
  databaseUrl: string | undefined;
  nodeEnv: string | undefined;
  /** PM2 / cluster workers; default 1 matches DEPLOY_*.md */
  appInstances?: number;
}): PrismaDatabaseUrlAuditLine[] {
  const lines: PrismaDatabaseUrlAuditLine[] = [];
  const { databaseUrl, nodeEnv, appInstances = 1 } = options;
  const isProduction = nodeEnv === 'production';
  const params = parsePrismaMysqlUrlParams(databaseUrl);

  if (!databaseUrl?.trim()) {
    if (isProduction) {
      lines.push({ level: 'warn', message: 'DATABASE_URL is not set; Prisma cannot connect.' });
    }
    return lines;
  }

  if (!params) {
    lines.push({ level: 'warn', message: 'DATABASE_URL could not be parsed for pool parameters.' });
    return lines;
  }

  const effectiveLimit =
    params.connectionLimit ?? estimatePrismaDefaultConnectionLimit();
  const totalAppConnections = effectiveLimit * Math.max(1, appInstances);

  if (isProduction && params.connectionLimit == null) {
    lines.push({
      level: 'warn',
      message:
        `DATABASE_URL has no connection_limit (Prisma 5 default ≈ ${estimatePrismaDefaultConnectionLimit()} per process). ` +
        `On production, set connection_limit=${RECOMMENDED_PRODUCTION_CONNECTION_LIMIT}–5 for a single PM2 worker.`,
    });
  }

  if (params.connectionLimit != null && params.connectionLimit > RECOMMENDED_MAX_CONNECTION_LIMIT_PER_PROCESS) {
    lines.push({
      level: 'warn',
      message:
        `connection_limit=${params.connectionLimit} is high for a 4 GB VPS. ` +
        `Cap per process at ≤${RECOMMENDED_MAX_CONNECTION_LIMIT_PER_PROCESS} unless MySQL max_connections and RAM are verified.`,
    });
  }

  if (appInstances > 1 && (params.connectionLimit ?? 0) > 5) {
    lines.push({
      level: 'warn',
      message:
        `PM2-style multi-instance deploy (${appInstances} workers) × connection_limit=${params.connectionLimit} ` +
        `≈ ${totalAppConnections} DB connections from the API alone.`,
    });
  }

  lines.push({
    level: 'log',
    message:
      `Prisma MySQL pool: ${formatDatabaseUrlForLog(databaseUrl)} | ` +
      `limit=${params.connectionLimit ?? `default~${effectiveLimit}`}, ` +
      `pool_timeout=${params.poolTimeoutSec ?? 10}s (Prisma default), ` +
      `connect_timeout=${params.connectTimeoutSec ?? 5}s (Prisma default) | ` +
      `~${totalAppConnections} conn(s) from API (${appInstances} process × pool)`,
  });

  return lines;
}