import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { AdminOnly } from '../auth/decorators';
import { MoneyService } from '../services/money.service';

@AdminOnly()
@Controller('money')
export class MoneyController {
  constructor(private readonly svc: MoneyService) {}

  @Get('overview')
  overview() {
    return this.svc.overview();
  }

  @Post('accounts')
  createAccount(@Body() body: any, @Req() req: any) {
    return this.svc.createAccount(body, req.user);
  }

  @Post('move')
  move(@Body() body: any, @Req() req: any) {
    return this.svc.move(body, req.user);
  }

  @Get('entries')
  entries(@Query('limit') limit?: string) {
    return this.svc.entries(limit ? Number(limit) : 300);
  }

  @Get('closing')
  closingPreview() {
    return this.svc.closingPreview();
  }

  @Post('closing')
  closeDay(@Body() body: any, @Req() req: any) {
    return this.svc.closeDay(body, req.user);
  }

  @Get('closings')
  closings() {
    return this.svc.closings();
  }
}
