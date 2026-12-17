import { Body, Controller, Get, Post, Request, UseGuards } from '@nestjs/common';
import { DataFetchAdminAuthService } from './auth.service';
import { DataFetchAdminLoginDto } from '../dto/login.dto';
import { DataFetchAdminGuard } from '../guards/data-fetch-admin.guard';

@Controller('data-fetch-admin/auth')
export class DataFetchAdminAuthController {
  constructor(private readonly authService: DataFetchAdminAuthService) {}

  @Post('login')
  login(@Body() dto: DataFetchAdminLoginDto) {
    return this.authService.login(dto);
  }

  @Get('me')
  @UseGuards(DataFetchAdminGuard)
  me(@Request() req: { user: { sub: string } }) {
    return this.authService.validateUser(req.user.sub);
  }
}
