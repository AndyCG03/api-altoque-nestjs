import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database.service';
import { EltoqueClient } from '../eltoque/eltoque.client';
import {
  FormalesEltoque,
  HistoricoEltoque,
  SerieHistorica,
  TasasEltoque,
} from '../eltoque/eltoque.types';
import { TasasHistoryService } from '../tasas/tasas-history.service';
import {
  fechaEnHabana,
  isoAhoraEnHabana,
  isoDesdeHabana,
  ZONA_HABANA,
} from '../common/fecha.util';

const MINUTO = 60_000;
export const TTL = {
  tasas: 10 * MINUTO,
  historico: 60 * MINUTO,
  formales: 60 * MINUTO,
};
const ESPERA_MAXIMA_CON_CACHE_MS = 4000;
const PAUSA_TRAS_FALLO_MS = MINUTO;

/** La base de datos (y las apps antiguas) llaman ECU al euro. */
const codigoInterno = (moneda: string) => (moneda === 'EUR' ? 'ECU' : moneda);

interface Entrada<T> {
  datos: T;
  actualizadoAt: number;
}

@Injectable()
export class MercadoService {
  private readonly logger = new Logger(MercadoService.name);
  private readonly enVuelo = new Map<string, Promise<Entrada<unknown>>>();
  private readonly ultimoFallo = new Map<string, number>();

  constructor(
    private readonly eltoque: EltoqueClient,
    private readonly db: DatabaseService,
    private readonly historial: TasasHistoryService,
    private readonly config: ConfigService,
  ) {}

  // ─── Respuestas públicas ──────────────────────────────────

  async tasas() {
    const { datos } = await this.obtener('tasas', TTL.tasas, () =>
      this.cargarTasas(),
    );
    const anteriores = await this.valoresDeAyer();

    return {
      actualizado: isoDesdeHabana(datos.fecha, datos.hora),
      zona_horaria: ZONA_HABANA,
      ventana: datos.ventana,
      tasas: datos.tasas.map((t) => {
        const anterior = anteriores.get(t.moneda) ?? null;
        const variacion =
          anterior === null ? null : Number((t.valor - anterior).toFixed(2));
        return {
          ...t,
          anterior,
          variacion,
          variacion_porcentual:
            variacion === null || !anterior
              ? null
              : Number(((variacion / anterior) * 100).toFixed(2)),
        };
      }),
    };
  }

  async historico(moneda?: string, dias = 90) {
    const { datos } = await this.obtenerHistorico();
    const desde = fechaEnHabana(new Date(Date.now() - dias * 24 * 60 * MINUTO));

    const series: SerieHistorica[] = [...datos.monedas];
    // elTOQUE todavía no publica histórico de Zelle: se arma con lo guardado aquí.
    if (!series.some((s) => s.moneda === 'ZELLE')) {
      const propios = this.historial.getCierresDiarios('ZELLE', desde);
      if (propios.length > 0) {
        series.push({
          moneda: 'ZELLE',
          nombre: 'Zelle',
          tipo: 'metodo_pago',
          dias: propios,
        });
      }
    }

    return {
      desde,
      hasta: datos.hasta,
      zona_horaria: ZONA_HABANA,
      monedas: series
        .filter((s) => !moneda || s.moneda === moneda)
        .map((s) => ({
          moneda: s.moneda,
          nombre: s.nombre,
          tipo: s.tipo,
          dias: s.dias
            .filter((d) => d.fecha >= desde)
            .map((d) => ({
              fecha: d.fecha,
              valor: d.valor,
              calculo: d.calculo,
            })),
        })),
    };
  }

  async formales() {
    const { datos, actualizadoAt } = await this.obtener(
      'formales',
      TTL.formales,
      () => this.eltoque.formales(),
    );
    return {
      actualizado: isoAhoraEnHabana(new Date(actualizadoAt)),
      ...datos,
    } as FormalesEltoque & { actualizado: string };
  }

  // ─── Actualización (cron y bajo demanda) ──────────────────

  /** Refresca las tasas informales si vencieron. No lanza: útil para /tasas. */
  async asegurarTasas(): Promise<void> {
    try {
      await this.obtener('tasas', TTL.tasas, () => this.cargarTasas());
    } catch (error) {
      this.logger.warn(`No se pudo actualizar: ${(error as Error).message}`);
    }
  }

  /** Lo que hace cada corrida del cron. */
  async actualizarTodo(): Promise<void> {
    await this.refrescar('tasas', () => this.cargarTasas());
    for (const [clave, cargar] of [
      ['historico', () => this.eltoque.historico()],
      ['formales', () => this.eltoque.formales()],
    ] as const) {
      const cache = this.leer(clave);
      if (cache && Date.now() - cache.actualizadoAt < TTL[clave]) continue;
      await this.refrescar<unknown>(clave, cargar);
    }
  }

  private async cargarTasas(): Promise<TasasEltoque> {
    const datos = await this.eltoque.tasas();
    const valores: Record<string, number> = {};
    for (const t of datos.tasas) valores[codigoInterno(t.moneda)] = t.valor;

    // La columna `fecha` guarda la hora de La Habana con sufijo Z desde la v1.
    // Se mantiene así para no mezclar dos convenciones en el histórico.
    const fecha = new Date(`${datos.fecha}T${datos.hora}Z`);
    if (!this.historial.existeDia(fecha)) {
      this.historial.guardarSnapshot(fecha, valores);
    }
    return datos;
  }

  private async valoresDeAyer(): Promise<Map<string, number>> {
    const hoy = fechaEnHabana();
    const valores = new Map<string, number>();
    try {
      const { datos } = await this.obtenerHistorico();
      for (const serie of datos.monedas) {
        const previo = serie.dias.filter((d) => d.fecha < hoy).at(-1);
        if (previo) valores.set(serie.moneda, previo.valor);
      }
    } catch (error) {
      this.logger.warn(`Sin histórico: ${(error as Error).message}`);
    }
    if (!valores.has('ZELLE')) {
      const previo = this.historial
        .getCierresDiarios('ZELLE', '0000-00-00')
        .filter((d) => d.fecha < hoy)
        .at(-1);
      if (previo) valores.set('ZELLE', previo.valor);
    }
    return valores;
  }

  private obtenerHistorico() {
    return this.obtener<HistoricoEltoque>('historico', TTL.historico, () =>
      this.eltoque.historico(),
    );
  }

  // ─── Caché ────────────────────────────────────────────────

  /**
   * Devuelve la caché si está vigente. Si venció, intenta refrescar y espera
   * unos segundos; si elTOQUE no responde, entrega la copia anterior.
   */
  private async obtener<T>(
    clave: string,
    ttl: number,
    cargar: () => Promise<T>,
  ): Promise<Entrada<T>> {
    const cache = this.leer<T>(clave);
    if (cache && Date.now() - cache.actualizadoAt < ttl) return cache;

    if (cache) {
      const bajoDemanda =
        this.config.get<string>('ACTUALIZAR_BAJO_DEMANDA', 'true') === 'true';
      const falloReciente =
        Date.now() - (this.ultimoFallo.get(clave) ?? 0) < PAUSA_TRAS_FALLO_MS;
      if (!bajoDemanda || falloReciente) return cache;

      return Promise.race([
        this.refrescar(clave, cargar).catch(() => cache),
        new Promise<Entrada<T>>((resolve) =>
          setTimeout(() => resolve(cache), ESPERA_MAXIMA_CON_CACHE_MS).unref(),
        ),
      ]);
    }

    return this.refrescar(clave, cargar);
  }

  /** Una sola petición en curso por recurso, aunque lleguen muchas a la vez. */
  private refrescar<T>(
    clave: string,
    cargar: () => Promise<T>,
  ): Promise<Entrada<T>> {
    const actual = this.enVuelo.get(clave) as Promise<Entrada<T>> | undefined;
    if (actual) return actual;

    const promesa = cargar()
      .then((datos) => {
        const entrada = { datos, actualizadoAt: Date.now() };
        this.db.guardarCache(clave, JSON.stringify(datos), entrada.actualizadoAt);
        this.ultimoFallo.delete(clave);
        return entrada;
      })
      .catch((error) => {
        this.ultimoFallo.set(clave, Date.now());
        throw error;
      })
      .finally(() => this.enVuelo.delete(clave));

    this.enVuelo.set(clave, promesa);
    return promesa;
  }

  private leer<T>(clave: string): Entrada<T> | null {
    const fila = this.db.leerCache(clave);
    if (!fila) return null;
    try {
      return {
        datos: JSON.parse(fila.json) as T,
        actualizadoAt: fila.actualizadoAt,
      };
    } catch {
      return null;
    }
  }
}
