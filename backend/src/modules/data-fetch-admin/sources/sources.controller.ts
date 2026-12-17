import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as multer from 'multer';
import { FetchEventsService } from '../../super-admin/fetch-events/fetch-events.service';
import { DataFetchAdminGuard } from '../guards/data-fetch-admin.guard';

const ROSTER_MAX_SIZE = 12 * 1024 * 1024;

@Controller('data-fetch-admin')
@UseGuards(DataFetchAdminGuard)
export class DataFetchAdminSourcesController {
  constructor(private readonly fetchEvents: FetchEventsService) {}

  @Get('overview')
  async overview() {
    const [sources, runs] = await Promise.all([
      this.fetchEvents.listSources(),
      this.fetchEvents.listRecentRuns(8),
    ]);
    const active = sources.filter((s) => s.isActive).length;
    const events = sources.reduce((sum, s) => sum + (s.totalEvents ?? 0), 0);
    return {
      sourceCount: sources.length,
      activeSources: active,
      totalEvents: events,
      recentRuns: runs,
    };
  }

  @Get('sources')
  listSources() {
    return this.fetchEvents.listSources();
  }

  @Post('sources/url')
  addUrl(
    @Body()
    body: {
      universityName?: string;
      location?: string;
      officialWebsite?: string;
      url?: string;
    },
  ) {
    return this.fetchEvents.addUrlSource(body);
  }

  @Post('sources/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: ROSTER_MAX_SIZE },
    }),
  )
  uploadRoster(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Spreadsheet file is required');
    const buffer = file.buffer;
    if (!buffer?.length) throw new BadRequestException('Could not read file');
    return this.fetchEvents.ingestCsv(buffer, file.originalname);
  }

  @Post('sources/bulk')
  bulkPaste(@Body() body: { text?: string }) {
    const text = body.text?.trim();
    if (!text) {
      throw new BadRequestException('Paste roster text with a header row (University, Events Calendar, …).');
    }
    return this.fetchEvents.ingestCsv(Buffer.from(text, 'utf-8'), 'paste.tsv');
  }

  @Patch('sources/:id/sync-interval')
  setSyncInterval(
    @Param('id') id: string,
    @Body() body: { syncIntervalHours?: number | null },
  ) {
    return this.fetchEvents.setSourceSyncInterval(
      id,
      body.syncIntervalHours === undefined ? null : body.syncIntervalHours,
    );
  }

  @Post('sources/:id/sync')
  syncOne(@Param('id') id: string) {
    return this.fetchEvents.syncOne(id);
  }

  @Post('sync')
  syncAll() {
    return this.fetchEvents.syncAll();
  }

  @Get('sync/jobs/:jobId')
  getSyncJob(@Param('jobId') jobId: string) {
    return this.fetchEvents.getSyncJob(jobId);
  }

  @Delete('sources/:id')
  deleteSource(@Param('id') id: string) {
    return this.fetchEvents.deleteSource(id);
  }

  @Get('runs')
  listRuns(@Query('limit') limit?: string) {
    return this.fetchEvents.listRecentRuns(limit ? Number(limit) : 50);
  }

  @Get('events')
  listEvents(
    @Query('search') search?: string,
    @Query('sourceId') sourceId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
  ) {
    return this.fetchEvents.listEvents({
      search,
      sourceId,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      sort: (sort as 'startDate' | 'firstSeenAt' | 'title') || undefined,
      order: (order as 'asc' | 'desc') || undefined,
    });
  }

  @Post('publish')
  publish(@Body() body: { sourceIds?: string[] }) {
    return this.fetchEvents.publishSourcesForPublic(body?.sourceIds);
  }

  @Post('sources/:id/publish')
  publishOne(@Param('id') id: string) {
    return this.fetchEvents.publishSourcesForPublic([id]);
  }
}
