import { Controller, Get, Post, Body, Req } from '@nestjs/common';
import { UsersService } from '../services/users.service';
import { Public } from '../auth/decorators';

@Controller('auth')
export class AuthController {
  constructor(private readonly users: UsersService) {}

  @Public()
  @Get('status')
  status() {
    return this.users.status();
  }

  @Public()
  @Post('setup')
  setup(@Body() body: any) {
    return this.users.setup(body);
  }

  @Public()
  @Post('recover')
  recover(@Body() body: any) {
    return this.users.recoverAdmin(body);
  }

  @Public()
  @Post('login')
  login(@Body() body: { username: string; password: string }) {
    return this.users.login(body?.username, body?.password);
  }

  @Get('me')
  me(@Req() req: any) {
    return this.users.view(req.user);
  }

  @Post('change-password')
  change(@Req() req: any, @Body() body: { current: string; next: string }) {
    return this.users.changeOwnPassword(req.user.id, body?.current, body?.next);
  }
}
