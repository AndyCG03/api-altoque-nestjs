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
    const hashApp = this.configService.get<string>('API_KEY_HASH');
    if (!hashApp) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const clave = request.headers['x-api-key'];
    const hash = crypto
      .createHash('sha256')
      .update(typeof clave === 'string' ? clave : '')
      .digest('hex');

    if (clave && (hash === hashApp || this.hashesInvitados().includes(hash))) {
      return true;
    }
    throw new UnauthorizedException('API key inválida o ausente');
  }

  private hashesInvitados(): string[] {
    return (this.configService.get<string>('API_KEYS_INVITADOS') ?? '')
      .split(',')
      .map((entrada) => entrada.split(':').pop()!.trim().toLowerCase())
      .filter((hash) => /^[0-9a-f]{64}$/.test(hash));
  }
}
