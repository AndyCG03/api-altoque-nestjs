import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import {
  FormalesEltoque,
  HistoricoEltoque,
  TasasEltoque,
} from './eltoque.types';

const ESPERA_429_POR_DEFECTO_S = 60;

@Injectable()
export class EltoqueClient {
  /** Mientras esté en el futuro, no se llama a elTOQUE (respuesta 429). */
  private bloqueadoHasta = 0;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  tasas() {
    return this.get<TasasEltoque>('/v2/tasas');
  }

  /** Sin parámetros, elTOQUE devuelve los últimos 90 días de todas las monedas. */
  historico() {
    return this.get<HistoricoEltoque>('/v2/historico');
  }

  formales() {
    return this.get<FormalesEltoque>('/v2/tasas-formales');
  }

  private async get<T>(ruta: string): Promise<T> {
    const baseUrl =
      this.configService.get<string>('ELTOQUE_API_URL') ??
      'https://tasas.eltoque.com';
    const token = this.configService.get<string>('ELTOQUE_API_TOKEN');

    if (!token) {
      throw new InternalServerErrorException(
        'Falta configurar ELTOQUE_API_TOKEN en las variables de entorno',
      );
    }

    if (Date.now() < this.bloqueadoHasta) {
      throw new BadGatewayException(
        'elTOQUE rate limit (429). Esperando antes de reintentar.',
      );
    }

    try {
      const response = await firstValueFrom(
        this.httpService.get<T>(`${baseUrl}${ruta}`, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            Accept: 'application/json, text/plain, */*',
            'Accept-Language': 'es-CU,es;q=0.9,en;q=0.8',
            'Cache-Control': 'no-cache',
            Referer: 'https://tasas.eltoque.com/',
            Authorization: `Bearer ${token}`,
          },
          timeout: 15_000,
          decompress: true,
        }),
      );

      if (!response.data || typeof response.data !== 'object') {
        throw new BadGatewayException('Respuesta inesperada de elTOQUE');
      }
      return response.data;
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;
      const axiosError = error as AxiosError;

      if (!axiosError.response) {
        throw new BadGatewayException(
          'No se pudo contactar con la API de elTOQUE',
        );
      }

      const { status, data, headers } = axiosError.response;

      if (status === 429) {
        const espera =
          Number(headers?.['retry-after']) || ESPERA_429_POR_DEFECTO_S;
        this.bloqueadoHasta = Date.now() + espera * 1000;
        throw new BadGatewayException(
          `elTOQUE rate limit (429). Esperando ${espera} s.`,
        );
      }

      if (typeof data === 'string' && data.includes('Just a moment')) {
        throw new BadGatewayException(
          'Cloudflare bloqueó la petición. Se reintentará más tarde.',
        );
      }

      throw new BadGatewayException(`elTOQUE respondió ${status} en ${ruta}`);
    }
  }
}
