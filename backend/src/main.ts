import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { RedactingLogger } from './common/redacting-logger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });
  const logger = new RedactingLogger();
  app.useLogger(logger);
  const trustProxy = process.env.TRUST_PROXY === 'true';
  // The reverse proxy (Caddy) runs on this machine. Without trusting it, every visitor looks like
  // 127.0.0.1 and the whole site shares one rate-limit bucket. Only loopback is trusted by default,
  // so a client cannot spoof its own address.
  app.getHttpAdapter().getInstance().set('trust proxy', trustProxy || 'loopback');
  app.use(helmet());
  app.setGlobalPrefix('v1', { exclude: ['health/(.*)'] });
  const configuredOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin) return callback(null, true);
      if (process.env.NODE_ENV !== 'production') {
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
      }
      if (configuredOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('VivuGo API')
    .setDescription('VivuGo travel platform REST API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = Number(process.env.APP_PORT ?? 3000);
  await app.listen(port);
  logger.log({ event: 'server_started', port, environment: process.env.NODE_ENV }, 'Bootstrap');
}

bootstrap().catch((error: unknown) => {
  const logger = new Logger('Bootstrap');
  logger.error('Backend bootstrap failed. Check configuration and dependencies.');
  if (process.env.NODE_ENV !== 'production' && error instanceof Error) {
    logger.error(error.message);
  }
  process.exit(1);
});
