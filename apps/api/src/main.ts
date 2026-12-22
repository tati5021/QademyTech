import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { AttemptStore } from './modules/limits/attempt-store';
import { rateLimit, trustedProxies } from './modules/limits/rate-limit';

async function bootstrap() {
  // rawBody: the Razorpay webhook signature is checked against the exact bytes received.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  app.set('trust proxy', trustedProxies());
  // CORS first, so a browser can read why a request was refused; then the limits (NFR-003), before any body is read.
  app.enableCors({ origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000', credentials: true });
  app.use(rateLimit(app.get(AttemptStore)));
  // The course builder saves a whole course in one request; everything else is far smaller.
  app.useBodyParser('json', { limit: '8mb' });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port);
  console.log(`Qademy API listening on http://localhost:${port}/api`);
}

bootstrap();
