import 'reflect-metadata';
import { access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Module, ShutdownSignal } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ConfigurationError, type ServerConfig } from './config/server.js';
import { HealthController } from './health/presentation/health.controller.js';
import { NotFoundFilter } from './site/presentation/not-found.filter.js';
import { hashedAssetsPath, serveSite } from './site/presentation/serve-site.js';

export async function startServer(readConfig: () => ServerConfig, host = '0.0.0.0'): Promise<void> {
  try {
    const config = readConfig();
    const publicDirectory = resolve(process.env.PUBLIC_DIR ?? 'public');
    await Promise.all(['index.html', '404.html'].map(file => access(join(publicDirectory, file))));

    @Module({
      imports: [
        ServeStaticModule.forRoot({
          rootPath: join(publicDirectory, '_next', 'static'),
          serveRoot: hashedAssetsPath,
          // The mounted Express loader expects a string and adds an HTML handler.
          // Exclude the asset namespace from that handler so misses reach the 404 filter.
          renderPath: '',
          exclude: [`${hashedAssetsPath}{/{*asset}}`],
          serveStaticOptions: { immutable: true, maxAge: '1y', redirect: false, index: false },
        }),
      ],
      controllers: [HealthController],
    })
    class AppModule {}

    const app = await NestFactory.create<NestExpressApplication>(AppModule, new ExpressAdapter(), {
      abortOnError: false,
      logger: false,
    });
    app.disable('x-powered-by');
    app.use(serveSite(publicDirectory));
    app.useGlobalFilters(new NotFoundFilter(publicDirectory));
    app.enableShutdownHooks([ShutdownSignal.SIGTERM], { useProcessExit: true });
    await app.listen(config.port, host);
    console.info(JSON.stringify({ event: 'server_ready', port: config.port }));
  } catch (error) {
    const message =
      error instanceof ConfigurationError ? error.message : 'Application startup failed.';
    console.error(message);
    process.exitCode = 1;
  }
}
