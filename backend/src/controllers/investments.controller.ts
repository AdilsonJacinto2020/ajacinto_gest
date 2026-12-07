import { Controller, Get, Post, Param, Body } from '@nestjs/common';
import { AdminOnly } from '../auth/decorators';
import { InvestmentsService } from '../services/investments.service';

@AdminOnly()
@Controller('investments')
export class InvestmentsController {
  constructor(private readonly svc: InvestmentsService) {}

  @Get()
  list() {
    return this.svc.findAll();
  }

  @Post()
  create(@Body() body: any) {
    return this.svc.create(body);
  }

  @Post(':id/movements')
  addMovement(@Param('id') id: string, @Body() body: any) {
    return this.svc.addMovement(id, body);
  }
}
