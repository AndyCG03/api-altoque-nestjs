import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class HeadersInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const response = context.switchToHttp().getResponse();

    response.header('X-API-Version', '1.0.0');
    response.header('Cache-Control', 'no-store, max-age=0');

    return next.handle().pipe(
      map((body) => {
        response.header('X-API-Version', '1.0.0');
        return body;
      }),
    );
  }
}