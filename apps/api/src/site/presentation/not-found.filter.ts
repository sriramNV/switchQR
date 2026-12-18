import { Catch, NotFoundException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import { isAssetPath, isReservedPath, sendNotFoundPage } from './serve-site.js';

@Catch(NotFoundException)
export class NotFoundFilter implements ExceptionFilter<NotFoundException> {
  constructor(private readonly publicDirectory: string) {}

  catch(_exception: NotFoundException, host: ArgumentsHost): void {
    const request = host.switchToHttp().getRequest<Request>();
    const response = host.switchToHttp().getResponse<Response>();
    const path = request.path.toLowerCase();

    if (path === '/api' || path.startsWith('/api/')) {
      response.status(404).json({ code: 'NOT_FOUND', message: 'API route not found.' });
      return;
    }

    if (path === '/r' || path.startsWith('/r/')) {
      response.setHeader('Cache-Control', 'no-store');
      response.status(404).type('text/plain').send('QR link not found.');
      return;
    }

    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      !isReservedPath(path) &&
      !isAssetPath(path)
    ) {
      sendNotFoundPage(response, this.publicDirectory);
      return;
    }

    response.status(404).type('text/plain').send('Not found.');
  }
}
