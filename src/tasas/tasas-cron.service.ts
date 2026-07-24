import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TasasHistoryService } from './tasas-history.service';
import { TasasService } from './tasas.service';
import { acquireLock, releaseLock } from '../common/cron-lock.util';

const MIN_INTERVALO_MS = 10 * 60 * 1000;
const MAX_INTERVALO_MS = 25 * 60 * 1000;

@Injectable()
export class TasasCronService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TasasCronService.name);
  private timeoutRef: NodeJS.Timeout | null = null;
  private detenido = false;

  constructor(
    private readonly tasasService: TasasService,
    private readonly tasasHistoryService: TasasHistoryService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    const cronHabilitado = this.configService.get<string>('CRON_ENABLED', 'false');

    if (cronHabilitado !== 'true') {
      this.logger.warn(
        '⛔ Cron DESHABILITADO (CRON_ENABLED != true). No se harán peticiones a elTOQUE.',
      );
      return;
    }

    if (!acquireLock()) {
      this.logger.warn(
        '⛔ Otra instancia ya lidera el cron. Esta instancia no programará el timer.',
      );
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
      const delayForzado = await this.guardarSnapshotPeriodico();

      const proximoIntervalo =
        delayForzado ?? this.randomEntre(MIN_INTERVALO_MS, MAX_INTERVALO_MS);
      this.logger.log(
        `Próxima actualización en ~${Math.round(proximoIntervalo / 60000)} min`,
      );
      this.programarSiguiente(proximoIntervalo);
    }, delayMs);
  }

  /**
   * Ejecuta el snapshot. Devuelve null si se debe usar el intervalo normal,
   * o un delay específico si se debe forzar una espera más larga (rate limit).
   */
  private async guardarSnapshotPeriodico(): Promise<number | null> {
    try {
      if (this.tasasHistoryService.yaSeEjecutoRecientemente(5)) {
        this.logger.warn('Ya existe un snapshot muy reciente. Se omite.');
        return null;
      }

      const snapshot = await this.tasasService.getLatestSnapshot();
      const result = await this.tasasHistoryService.guardarSnapshot(
        snapshot.fecha,
        snapshot.tasas,
      );
      this.logger.log(
        `Snapshot guardado: ${result.created} tasas en ${snapshot.fecha.toISOString()}`,
      );
    } catch (error) {
      this.logger.error('Error guardando snapshot periódico', error as Error);
      const msg = (error as Error).message ?? '';
      if (msg.includes('rate limit')) {
        this.logger.warn(
          'Rate limit de elTOQUE. Forzando espera de ~60 min.',
        );
        return this.randomEntre(55 * 60 * 1000, 65 * 60 * 1000);
      }
    }
    return null;
  }
}