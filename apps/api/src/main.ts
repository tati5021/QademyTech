import 'reflect-metadata';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { logRequest, ReportingFilter, ReportingLogger, startErrorTracking } from './error-tracking';
import { AttemptStore } from './modules/limits/attempt-store';
import { RequestMetrics } from './modules/system/request-metrics';
import { requestLog } from './modules/system/request-log';
import { rateLimit, trustedProxies } from './modules/limits/rate-limit';
import { sameSiteOnly, secretProblems, securityHeaders } from './security';

async function bootstrap() {
  // A live site doesn't start with missing or example secrets (NFR-004).
  const problems = secretProblems();
  if (problems.length) throw new Error(`Qademy can't start in production: ${problems.join('; ')}.`);
  startErrorTracking();
  // rawBody: the Razorpay webhook signature is checked against the exact bytes received.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true, logger: new ReportingLogger() });
  app.set('trust proxy', trustedProxies());
  app.disable('x-powered-by');
  // First, so refused requests have a number and are counted too (NFR-016).
  app.use(requestLog(app.get(RequestMetrics), logRequest));
  app.use(securityHeaders());
  // CORS first, so a browser can read why a request was refused; then the limits (NFR-003), before any body is read.
  app.enableCors({ origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000', credentials: true });
  app.use(rateLimit(app.get(AttemptStore)));
  // Changes only from Qademy's own pages, never from a form or script on another site (NFR-004).
  app.use(sameSiteOnly());
  // The course builder saves a whole course in one request; everything else is far smaller.
  app.useBodyParser('json', { limit: '8mb' });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  app.useGlobalFilters(new ReportingFilter(app.get(HttpAdapterHost).httpAdapter));

  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port);
  new Logger('API').log(`Qademy API listening on http://localhost:${port}/api`);
}

bootstrap();
