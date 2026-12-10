import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { httpMetricKey } from './http-path.util';

type RouteSamples = {
  durationsMs: number[];
};

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

const MAX_ROUTES = 256;
const MAX_SAMPLES_PER_ROUTE = 400;

@Injectable()
export class HttpPerformanceMetricsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('HttpMetrics');
  private readonly byRoute = new Map<string, RouteSamples>();
  private globalSamples: number[] = [];
  private summaryTimer: ReturnType<typeof setInterval> | undefined;

  record(method: string, normalizedPath: string, durationMs: number): void {
    if (!Number.isFinite(durationMs) || durationMs < 0) return;
    const key = httpMetricKey(method, normalizedPath);
    this.pushSample(this.byRoute, key, durationMs, MAX_ROUTES, MAX_SAMPLES_PER_ROUTE);
    this.pushGlobal(durationMs);
  }

  getRoutePercentiles(method: string, normalizedPath: string) {
    const key = httpMetricKey(method, normalizedPath);
    return this.percentilesFor(this.byRoute.get(key)?.durationsMs ?? []);
  }

  getGlobalPercentiles() {
    return this.percentilesFor(this.globalSamples);
  }

  getSlowestRoutesByP95(limit: number) {
    const rows: { route: string; samples: number; p50: number; p95: number; p99: number }[] = [];
    for (const [route, bucket] of this.byRoute.entries()) {
      if (bucket.durationsMs.length === 0) continue;
      const p = this.percentilesFor(bucket.durationsMs);
      rows.push({ route, samples: bucket.durationsMs.length, p50: p.p50, p95: p.p95, p99: p.p99 });
    }
    rows.sort((a, b) => b.p95 - a.p95 || b.samples - a.samples);
    return rows.slice(0, Math.max(1, limit));
  }

  onModuleInit() {
    const enabled = process.env.LOG_HTTP_METRICS_SUMMARY === '1';
    if (!enabled) return;
    const intervalMs = Number(process.env.REQUEST_METRICS_INTERVAL_MS ?? 120_000);
    if (!Number.isFinite(intervalMs) || intervalMs < 10_000) return;
    this.summaryTimer = setInterval(() => this.logSummary(), intervalMs);
    this.summaryTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.summaryTimer) clearInterval(this.summaryTimer);
    if (process.env.LOG_HTTP_METRICS_SUMMARY === '1') {
      this.logSummary();
    }
  }

  logSummary(): void {
    const global = this.getGlobalPercentiles();
    const slowest = this.getSlowestRoutesByP95(
      Number(process.env.HTTP_METRICS_TOP_ROUTES ?? 10),
    );
    if (global.count === 0) return;

    this.logger.log(
      JSON.stringify({
        type: 'http_metrics_summary',
        windowSamples: global.count,
        global: { p50Ms: global.p50, p95Ms: global.p95, p99Ms: global.p99 },
        slowestByP95: slowest,
      }),
    );
  }

  private percentilesFor(samples: number[]) {
    const sorted = [...samples].sort((a, b) => a - b);
    return {
      count: sorted.length,
      p50: Math.round(percentile(sorted, 50) * 10) / 10,
      p95: Math.round(percentile(sorted, 95) * 10) / 10,
      p99: Math.round(percentile(sorted, 99) * 10) / 10,
    };
  }

  private pushSample(
    map: Map<string, RouteSamples>,
    key: string,
    durationMs: number,
    maxRoutes: number,
    maxPerRoute: number,
  ) {
    let bucket = map.get(key);
    if (!bucket) {
      if (map.size >= maxRoutes) return;
      bucket = { durationsMs: [] };
      map.set(key, bucket);
    }
    bucket.durationsMs.push(durationMs);
    if (bucket.durationsMs.length > maxPerRoute) {
      bucket.durationsMs.splice(0, bucket.durationsMs.length - maxPerRoute);
    }
  }

  private pushGlobal(durationMs: number) {
    this.globalSamples.push(durationMs);
    if (this.globalSamples.length > 2000) {
      this.globalSamples.splice(0, this.globalSamples.length - 2000);
    }
  }
}