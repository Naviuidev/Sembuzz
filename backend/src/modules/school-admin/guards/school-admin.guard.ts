import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { JwtPrincipalEnrichmentService } from '../../../common/auth/jwt-principal-enrichment.service';

@Injectable()
export class SchoolAdminGuard implements CanActivate {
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

      // Verify it's a school admin token (not super admin)
      if (payload.role !== 'school_admin') {
        throw new UnauthorizedException('Invalid token role');
      }

      await this.principalEnrichment.assertActiveSchoolAdmin(payload);
      request['user'] = payload;
      return true;
    } catch (error) {
      console.error('JWT verification error:', error);
      throw new UnauthorizedException('Invalid token');
    }
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
