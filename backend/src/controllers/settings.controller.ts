import { BadRequestException, Controller, Get, Post, Body } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppSetting } from '../entities/app-setting.entity';
import { AdminOnly } from '../auth/decorators';

const FOOTER_KEY = 'invoice_footer';

@Controller('settings')
export class SettingsController {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  @Get()
  async get() {
    const row = await this.ds.getRepository(AppSetting).findOne({ where: { key: FOOTER_KEY } });
    return { invoiceFooter: row?.value ?? '' };
  }

  @AdminOnly()
  @Post()
  async save(@Body() body: { invoiceFooter?: string }) {
    const v = String(body?.invoiceFooter ?? '');
    if (v.length > 600) throw new BadRequestException('Texto demasiado longo (máximo 600 caracteres).');
    await this.ds.getRepository(AppSetting).save({ key: FOOTER_KEY, value: v.trim() });
    return { invoiceFooter: v.trim() };
  }
}
