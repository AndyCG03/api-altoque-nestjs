import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { TasasController } from './tasas.controller';
import { TasasHistoryService } from './tasas-history.service';
import { DatabaseService } from '../database.service';
import { TasasCronService } from './tasas-cron.service';
import { EltoqueClient } from '../eltoque/eltoque.client';
import { MercadoService } from '../mercado/mercado.service';
import { V2Controller } from '../mercado/v2.controller';

@Module({
  imports: [
    HttpModule.register({
      timeout: 15000,
    }),
  ],
  controllers: [TasasController, V2Controller],
  providers: [
    DatabaseService,
    TasasHistoryService,
    EltoqueClient,
    MercadoService,
    TasasCronService,
  ],
})
export class TasasModule {}
