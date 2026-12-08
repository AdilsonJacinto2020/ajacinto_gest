import { Controller, Get, Post, Body, Req } from '@nestjs/common';
import { InventoryService } from '../services/inventory.service';
import { AdminOnly } from '../auth/decorators';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly svc: InventoryService) {}

  @Get('status')
  status(@Req() req: any) {
    return this.svc.status(req.user);
  }

  @Post()
  create(@Body() body: any, @Req() req: any) {
    return this.svc.create(req.user, body);
  }

  @AdminOnly()
  @Get()
  list() {
    return this.svc.list();
  }
}
