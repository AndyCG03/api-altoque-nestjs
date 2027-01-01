import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import * as crypto from 'crypto';

/**
 * Acepta la clave de la app (API_KEY_HASH) y las de invitados
 * (API_KEYS_INVITADOS="nombre:hash,otro:hash"). Quitar una entrada de la
 * variable retira ese acceso sin afectar a los demás.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    // Sin clave configurada se cierra el acceso: un error en las variables de
    // entorno no debe dejar la API abierta.
    const validos = [
      this.configService.get<string>('API_KEY_HASH') ?? '',
      ...(this.configService.get<string>('API_KEYS_INVITADOS') ?? '')
        .split(',')
        .map((entrada) => entrada.split(':').pop() ?? ''),
    ]
      .map((hash) => hash.trim().toLowerCase())
      .filter((hash) => /^[0-9a-f]{64}$/.test(hash))
      .map((hash) => Buffer.from(hash, 'hex'));

    const request = context.switchToHttp().getRequest<Request>();
    const clave = request.headers['x-api-key'];
    const hash = crypto
      .createHash('sha256')
      .update(typeof clave === 'string' ? clave : '')
      .digest();

    if (clave && validos.some((v) => crypto.timingSafeEqual(v, hash))) {
      return true;
    }
    throw new UnauthorizedException('API key inválida o ausente');
  }
}
