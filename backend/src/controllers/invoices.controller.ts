import { Controller, Get, Post, Body, Query, Param, Req } from '@nestjs/common';
import { AdminOnly } from '../auth/decorators';
import { InvoicesService } from '../services/invoices.service';
import { PaymentMethod } from '../entities/invoice.entity';

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Get()
  async getInvoices(@Req() req: any, @Query('salePointId') salePointId?: string) {
    return this.invoicesService.findAll(req.user, salePointId);
  }

  @AdminOnly()
  @Get('breakdown')
  async breakdown() {
    return this.invoicesService.breakdown();
  }

  @Post()
  async createInvoice(
    @Body()
    body: {
      clientName?: string;
      clientNif?: string;
      clientPhone?: string;
      notes?: string;
      paymentMethod: PaymentMethod;
      salePointId: string;
      operatorName: string;
      items: Array<{
        operator: string;
        name: string;
        recipient: string;
        quantity: number;
        price: number;
      }>;
    },
    @Req() req: any,
  ) {
    return this.invoicesService.create(body, req.user);
  }

  @AdminOnly()
  @Post(':id/void')
  async voidInvoice(@Param('id') id: string, @Body() body: { reason: string }, @Req() req: any) {
    return this.invoicesService.voidInvoice(id, body?.reason, req.user.name);
  }
}
