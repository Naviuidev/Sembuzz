import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { JwtPrincipalEnrichmentService } from '../../../common/auth/jwt-principal-enrichment.service';
import type { MasterAdminJwtPayload } from '../types/master-admin-jwt.types';

@Injectable()
export class MasterAdminGuard implements CanActivate {
  constructor(
    private jwtService: JwtService,
    private principalEnrichment: JwtPrincipalEnrichmentService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException('No token provided');
    }

    try {
      const payload = await this.jwtService.verifyAsync(token);
      if (!payload.role && payload.sub === 'master-admin') {
        payload.role = 'master_admin';
      }
      if (payload.role !== 'master_admin' && payload.role !== 'school_master_admin') {
        throw new UnauthorizedException('Invalid token role');
      }
      request['user'] = await this.principalEnrichment.hydrateMasterAdminPayload(
        payload as MasterAdminJwtPayload,
      );
      return true;
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
