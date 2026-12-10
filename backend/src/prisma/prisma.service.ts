import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { addPrismaQueryDuration } from '../common/performance/request-performance.context';
import { auditPrismaDatabaseUrl } from './prisma-database-url.util';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const prismaLog = process.env.PRISMA_LOG;
    super({
      log:
        prismaLog === 'query'
          ? ['query', 'warn', 'error']
          : prismaLog === '1'
            ? ['warn', 'error']
            : [],
    });
  }

  async onModuleInit() {
    const appInstances = Number.parseInt(process.env.PM2_INSTANCES ?? '1', 10);
    for (const line of auditPrismaDatabaseUrl({
      databaseUrl: process.env.DATABASE_URL,
      nodeEnv: process.env.NODE_ENV,
      appInstances: Number.isFinite(appInstances) && appInstances > 0 ? appInstances : 1,
    })) {
      if (line.level === 'warn') {
        this.logger.warn(line.message);
      } else if (process.env.PRISMA_LOG_CONNECTION === '1') {
        this.logger.log(line.message);
      }
    }

    this.$use(async (params, next) => {
      const start = performance.now();
      const result = await next(params);
      addPrismaQueryDuration(performance.now() - start);
      return result;
    });
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
