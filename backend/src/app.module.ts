import { Module, OnModuleInit } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { SalePoint } from './entities/sale-point.entity';
import { Shift } from './entities/shift.entity';
import { Wallet, WalletType } from './entities/wallet.entity';
import { BalanceTransfer } from './entities/balance-transfer.entity';
import { Invoice } from './entities/invoice.entity';
import { InvoiceItem } from './entities/invoice-item.entity';
import { User, UserRole } from './entities/user.entity';
import { CashExpense } from './entities/cash-expense.entity';
import { BalanceAdjustment } from './entities/balance-adjustment.entity';
import { DocumentSequence } from './entities/document-sequence.entity';
import { Investment, InvestmentMovement } from './entities/investment.entity';
import { AppSetting } from './entities/app-setting.entity';
import { runPreSyncMigrations } from './migrate';
import { MoneyAccount, MoneyEntry, DailyClosing } from './entities/money.entity';
import { MoneyController } from './controllers/money.controller';
import { MoneyService } from './services/money.service';
import { Product, ProductLot, StockMovement, InventoryCount, InventoryLine } from './entities/product.entity';

import { PointsController } from './controllers/points.controller';
import { InvoicesController } from './controllers/invoices.controller';
import { TransfersController } from './controllers/transfers.controller';
import { WalletsController } from './controllers/wallets.controller';
import { AdminController } from './controllers/admin.controller';
import { InvestmentsController } from './controllers/investments.controller';
import { SettingsController } from './controllers/settings.controller';
import { AuthController } from './controllers/auth.controller';
import { ProductsController } from './controllers/products.controller';
import { InventoryController } from './controllers/inventory.controller';
import { ProductsService } from './services/products.service';
import { InventoryService } from './services/inventory.service';
import { UsersController } from './controllers/users.controller';
import { AuthGuard } from './auth/auth.guard';
import { UsersService } from './services/users.service';

import { PointsService } from './services/points.service';
import { InvoicesService } from './services/invoices.service';
import { TransfersService } from './services/transfers.service';
import { WalletsService } from './services/wallets.service';
import { InvestmentsService } from './services/investments.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: async () => {
        const url = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/adijacinto_db';
        const ssl =
          process.env.DATABASE_URL?.includes('neon.tech') || process.env.DATABASE_URL?.includes('supabase')
            ? { rejectUnauthorized: false }
            : false;
        // Converte colunas inteiras em decimais SEM perder dados (antes do TypeORM acertar as tabelas)
        await runPreSyncMigrations(url, ssl);
        return {
          type: 'postgres' as const,
          url,
          autoLoadEntities: true,
          // Cria/ajusta as tabelas sozinho. Quando o sistema estiver estável, defina DB_SYNC=false
          // no servidor para impedir qualquer alteração automática da estrutura.
          synchronize: process.env.DB_SYNC !== 'false',
          extra: { max: Number(process.env.DB_POOL_MAX) || 3 }, // poucas ligações por instância (serverless)
          ssl,
        };
      },
    }),
    TypeOrmModule.forFeature([
      SalePoint,
      Shift,
      Wallet,
      BalanceTransfer,
      Invoice,
      InvoiceItem,
      User,
      CashExpense,
      BalanceAdjustment,
      DocumentSequence,
      Investment,
      InvestmentMovement,
      MoneyAccount,
      MoneyEntry,
      DailyClosing,
      AppSetting,
      Product,
      ProductLot,
      StockMovement,
      InventoryCount,
      InventoryLine,
    ]),
  ],
  controllers: [
    PointsController,
    InvoicesController,
    TransfersController,
    WalletsController,
    AdminController,
    InvestmentsController,
    MoneyController,
    SettingsController,
    AuthController,
    UsersController,
    ProductsController,
    InventoryController,
  ],
  providers: [
    PointsService,
    InvoicesService,
    TransfersService,
    WalletsService,
    InvestmentsService,
    MoneyService,
    UsersService,
    ProductsService,
    InventoryService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule implements OnModuleInit {
  constructor(
    private readonly pointsService: PointsService,
    private readonly walletsService: WalletsService,
  ) {}

  async onModuleInit() {
    // Seed automático inicial para Pontos e Carteiras
    await this.pointsService.seedDefaultPoints();
    await this.walletsService.seedDefaultWallets();
  }
}
