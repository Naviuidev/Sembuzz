import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { JwtPrincipalEnrichmentService } from './jwt-principal-enrichment.service';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [JwtPrincipalEnrichmentService],
  exports: [JwtPrincipalEnrichmentService],
})
export class CommonAuthModule {}