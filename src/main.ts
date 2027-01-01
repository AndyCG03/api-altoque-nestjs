import 'reflect-metadata';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';


async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  // Hostinger sirve detrás de un proxy: sin esto, todos los usuarios comparten
  // el mismo límite de peticiones.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.getHttpAdapter().getInstance().disable('x-powered-by');

  const swaggerConfig = new DocumentBuilder()
    .setTitle('eltoque-nest-api')
    .setDescription('API proxy hacia elTOQUE para consultar tasas de cambio.')
    .setVersion('2.0.0')
    .addTag('tasas')
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'x-api-key',
        description: 'Clave de la app (no el token de elTOQUE).',
      },
      'x-api-key',
    )
    .addSecurityRequirements('x-api-key')
    .build();
  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api', app, swaggerDocument);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`API corriendo en http://localhost:${port}`);
  console.log(`Swagger disponible en http://localhost:${port}/api`);
}
bootstrap();
