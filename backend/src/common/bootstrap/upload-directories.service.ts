import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { mkdir } from 'fs/promises';
import { join } from 'path';

const UPLOAD_SUBDIRS = [
  'uploads',
  'uploads/post-images',
  'uploads/blog-images',
  'uploads/query-attachments',
  'uploads/external-config',
  'uploads/club-icons',
  'uploads/group-chat-icons',
  'uploads/sponsored-images',
  'uploads/banner-images',
  'uploads/chat-attachments',
  'uploads/registration-docs',
  'uploads/profile-pictures',
  'uploads/master-admin-docs',
];

/** Ensures upload folders exist once at startup (avoids sync mkdir per multipart request). */
@Injectable()
export class UploadDirectoriesService implements OnModuleInit {
  private readonly logger = new Logger(UploadDirectoriesService.name);

  async onModuleInit() {
    const root = process.cwd();
    await Promise.all(
      UPLOAD_SUBDIRS.map(async (rel) => {
        const dir = join(root, rel);
        try {
          await mkdir(dir, { recursive: true });
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          this.logger.warn(`Could not ensure upload dir ${rel}: ${message}`);
        }
      }),
    );
  }
}