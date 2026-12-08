import { BadRequestException, Controller, Get, Post, Body } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppSetting } from '../entities/app-setting.entity';
import { AdminOnly } from '../auth/decorators';

const FOOTER_KEY = 'invoice_footer';
const WHATSAPP_KEY = 'whatsapp_number';

@Controller('settings')
export class SettingsController {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  @Get()
  async get() {
    const rows = await this.ds.getRepository(AppSetting).find();
    const v = (k: string) => rows.find((r) => r.key === k)?.value ?? '';
    return { invoiceFooter: v(FOOTER_KEY), whatsappNumber: v(WHATSAPP_KEY) };
  }

  @AdminOnly()
  @Post()
  async save(@Body() body: { invoiceFooter?: string; whatsappNumber?: string }) {
    const repo = this.ds.getRepository(AppSetting);
    if (body?.invoiceFooter !== undefined) {
      const v = String(body.invoiceFooter);
      if (v.length > 600) throw new BadRequestException('Texto demasiado longo (máximo 600 caracteres).');
      await repo.save({ key: FOOTER_KEY, value: v.trim() });
    }
    if (body?.whatsappNumber !== undefined) {
      const digits = String(body.whatsappNumber).replace(/\D/g, '');
      if (digits.length > 15) throw new BadRequestException('Número de WhatsApp inválido.');
      await repo.save({ key: WHATSAPP_KEY, value: digits });
    }
    return this.get();
  }
}
