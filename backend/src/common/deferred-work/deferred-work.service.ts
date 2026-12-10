import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';

type DeferredJob = {
  id: string;
  name: string;
  run: () => Promise<void>;
  attempt: number;
  maxAttempts: number;
};

@Injectable()
export class DeferredWorkService implements OnModuleDestroy {
  private readonly logger = new Logger('DeferredWork');
  private readonly queue: DeferredJob[] = [];
  private active = 0;
  private drained = false;
  private readonly maxConcurrency = Math.max(
    1,
    Number(process.env.DEFERRED_WORK_CONCURRENCY ?? 2),
  );
  private readonly maxQueue = Math.max(
    50,
    Number(process.env.DEFERRED_WORK_MAX_QUEUE ?? 500),
  );
  private readonly baseRetryMs = Math.max(
    500,
    Number(process.env.DEFERRED_WORK_RETRY_MS ?? 2000),
  );

  /**
   * Queue background work (emails, notifications). Returns false if the queue is full.
   * Retries with backoff; logs permanent failures — does not block HTTP handlers.
   */
  enqueue(name: string, run: () => Promise<void>, maxAttempts = 3): boolean {
    if (this.drained) return false;
    if (this.queue.length >= this.maxQueue) {
      this.logger.error(JSON.stringify({ type: 'deferred_work_rejected', name, reason: 'queue_full' }));
      return false;
    }
    this.queue.push({
      id: randomUUID(),
      name,
      run,
      attempt: 0,
      maxAttempts: Math.max(1, maxAttempts),
    });
    this.pump();
    return true;
  }

  onModuleDestroy() {
    this.drained = true;
  }

  private pump() {
    while (this.active < this.maxConcurrency && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.active += 1;
      void this.execute(job).finally(() => {
        this.active -= 1;
        this.pump();
      });
    }
  }

  private async execute(job: DeferredJob) {
    job.attempt += 1;
    try {
      await job.run();
      if (job.attempt > 1) {
        this.logger.log(
          JSON.stringify({ type: 'deferred_work_succeeded', name: job.name, attempt: job.attempt }),
        );
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (job.attempt < job.maxAttempts) {
        const delayMs = this.baseRetryMs * 2 ** (job.attempt - 1);
        this.logger.warn(
          JSON.stringify({
            type: 'deferred_work_retry',
            name: job.name,
            attempt: job.attempt,
            delayMs,
            error: message,
          }),
        );
        setTimeout(() => {
          if (!this.drained) {
            this.queue.push(job);
            this.pump();
          }
        }, delayMs).unref?.();
        return;
      }
      this.logger.error(
        JSON.stringify({
          type: 'deferred_work_failed',
          name: job.name,
          attempts: job.attempt,
          error: message,
        }),
      );
    }
  }
}