import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MercadoService } from '../mercado/mercado.service';
import { acquireLock, releaseLock } from '../common/cron-lock.util';

const MIN_INTERVALO_MS = 10 * 60 * 1000;
const MAX_INTERVALO_MS = 25 * 60 * 1000;

@Injectable()
export class TasasCronService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TasasCronService.name);
  private timeoutRef: NodeJS.Timeout | null = null;
  private detenido = false;

  constructor(
    private readonly mercado: MercadoService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    const cronHabilitado = this.configService.get<string>('CRON_ENABLED', 'false');

    if (cronHabilitado !== 'true') {
      this.logger.warn('⛔ Cron DESHABILITADO (CRON_ENABLED != true).');
      return;
    }

    this.logger.log('✅ Cron habilitado, programando primera corrida...');
    this.programarSiguiente(this.randomEntre(30_000, 90_000));
  }

  onModuleDestroy() {
    this.detenido = true;
    if (this.timeoutRef) {
      clearTimeout(this.timeoutRef);
    }
    releaseLock();
  }

  private randomEntre(min: number, max: number): number {
    return Math.floor(min + Math.random() * (max - min));
  }

  private programarSiguiente(delayMs: number) {
    if (this.detenido) return;

    this.timeoutRef = setTimeout(async () => {
      await this.actualizar();
      const proximo = this.randomEntre(MIN_INTERVALO_MS, MAX_INTERVALO_MS);
      this.logger.log(`Próxima actualización en ~${Math.round(proximo / 60000)} min`);
      this.programarSiguiente(proximo);
    }, delayMs);
  }

  private async actualizar(): Promise<void> {
    // El lock se toma o se renueva en cada corrida: si el líder muere, otra
    // instancia lo releva en cuanto caduca.
    if (!acquireLock()) {
      this.logger.warn('Otra instancia lidera el cron. Se omite esta corrida.');
      return;
    }
    try {
      await this.mercado.actualizarTodo();
    } catch (error) {
      this.logger.error(`Error actualizando: ${(error as Error).message}`);
    }
  }
}
