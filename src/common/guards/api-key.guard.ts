import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import * as crypto from 'crypto';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const apiKey = request.headers['x-api-key'] as string | undefined;

    const expectedHash = this.configService.get<string>('API_KEY_HASH');

    if (!expectedHash) {
      return true;
    }

    const incomingHash = crypto
      .createHash('sha256')
      .update(apiKey ?? '')
      .digest('hex');

    if (!incomingHash || incomingHash !== expectedHash) {
      throw new UnauthorizedException('API key inválida o ausente');
    }

    return true;
  }
}
