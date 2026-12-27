import { Controller, Get, Post, Param, Body, Query, Req } from '@nestjs/common';
import { ProductsService } from '../services/products.service';
import { AdminOnly } from '../auth/decorators';

@Controller('products')
export class ProductsController {
  constructor(private readonly svc: ProductsService) {}

  @Get()
  list(@Req() req: any) {
    return this.svc.list(req.user);
  }

  @AdminOnly()
  @Get('summary')
  summary() {
    return this.svc.summary();
  }

  @AdminOnly()
  @Get('insights')
  insights() {
    return this.svc.insights();
  }

  @AdminOnly()
  @Get('movements')
  movements(@Query('productId') productId?: string) {
    return this.svc.movements(productId);
  }

  @AdminOnly()
  @Post()
  create(@Body() body: any, @Req() req: any) {
    return this.svc.create(body, req.user);
  }

  @AdminOnly()
  @Post(':id/update')
  update(@Param('id') id: string, @Body() body: any) {
    return this.svc.update(id, body);
  }

  @AdminOnly()
  @Post(':id/entry')
  entry(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.svc.entry(id, body, req.user);
  }

  @AdminOnly()
  @Post(':id/loss')
  loss(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.svc.loss(id, body, req.user);
  }

  @AdminOnly()
  @Post(':id/convert')
  convert(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.svc.convertUnit(id, body, req.user);
  }

  @AdminOnly()
  @Post(':id/adjust')
  adjust(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.svc.adjust(id, body, req.user);
  }
}
