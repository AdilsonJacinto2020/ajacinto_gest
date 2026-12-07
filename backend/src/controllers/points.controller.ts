import { Controller, Get, Post, Body, Param, Req } from '@nestjs/common';
import { AdminOnly } from '../auth/decorators';
import { PointsService } from '../services/points.service';

@Controller('points')
export class PointsController {
  constructor(private readonly pointsService: PointsService) {}

  @Get()
  async getPoints(@Req() req: any) {
    return this.pointsService.findAll(req.user);
  }

  @Get('my-shift')
  async myShift(@Req() req: any) {
    return this.pointsService.myShift(req.user);
  }

  @AdminOnly()
  @Post()
  async createPoint(
    @Body() body: { name: string; location?: string; assignedOperatorName?: string; initialCash?: number },
  ) {
    return this.pointsService.createPoint(body);
  }

  @AdminOnly()
  @Post(':id/update')
  async updatePoint(
    @Param('id') id: string,
    @Body() body: { name?: string; location?: string; assignedOperatorName?: string },
  ) {
    return this.pointsService.updatePoint(id, body);
  }

  @AdminOnly()
  @Get('adjustments')
  async getAllAdjustments() {
    return this.pointsService.getAdjustments();
  }

  @AdminOnly()
  @Post(':id/adjust-balance')
  async adjustBalance(
    @Param('id') id: string,
    @Body() body: { newBalance: number; reason: string; operatorName: string },
  ) {
    return this.pointsService.adjustCashBalance(
      id,
      Number(body.newBalance),
      body.reason,
      body.operatorName,
    );
  }

  @AdminOnly()
  @Get(':id/expenses')
  async getExpenses(@Param('id') id: string) {
    return this.pointsService.getExpenses(id);
  }

  @Post(':id/expenses')
  async addExpense(
    @Param('id') id: string,
    @Body() body: { amount: number; reason: string; operatorName: string },
    @Req() req: any,
  ) {
    return this.pointsService.addExpense(id, Number(body.amount), body.reason, req.user);
  }

  @Post(':id/open')
  async openShift(
    @Param('id') id: string,
    @Body() body: { operatorName: string; openingCash: number },
    @Req() req: any,
  ) {
    return this.pointsService.openShift(id, body.operatorName, Number(body.openingCash), req.user);
  }

  @Post(':id/close')
  async closeShift(
    @Param('id') id: string,
    @Body() body: { declaredCash: number },
    @Req() req: any,
  ) {
    return this.pointsService.closeShift(id, Number(body.declaredCash), req.user);
  }
}
