import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../prisma/prisma.service';
import { DataFetchAdminLoginDto } from '../dto/login.dto';

@Injectable()
export class DataFetchAdminAuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async login(dto: DataFetchAdminLoginDto) {
    const loginId = dto.loginId.trim();
    const admin = await this.prisma.dataFetchAdmin.findFirst({
      where: {
        isActive: true,
        OR: [{ loginId }, { email: loginId.toLowerCase() }],
      },
    });

    if (!admin) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const ok = await bcrypt.compare(dto.password, admin.password);
    if (!ok) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload = {
      sub: admin.id,
      userId: admin.platformUserId,
      loginId: admin.loginId,
      email: admin.email,
      role: 'data_fetch_admin',
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: this.toPublicUser(admin),
    };
  }

  async validateUser(adminId: string) {
    const admin = await this.prisma.dataFetchAdmin.findUnique({ where: { id: adminId } });
    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Account is inactive');
    }
    return this.toPublicUser(admin);
  }

  private toPublicUser(admin: {
    id: string;
    platformUserId: string;
    loginId: string;
    name: string;
    email: string;
    isFirstLogin: boolean;
  }) {
    return {
      id: admin.id,
      userId: admin.platformUserId,
      loginId: admin.loginId,
      name: admin.name,
      email: admin.email,
      isFirstLogin: admin.isFirstLogin,
    };
  }
}
