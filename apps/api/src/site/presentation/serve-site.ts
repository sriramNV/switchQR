import { extname, normalize } from 'node:path';
import express, { type RequestHandler, type Response } from 'express';
import { healthPath } from '@switchqr/shared';

export const hashedAssetsPath = '/_next/static';

const errorPagePaths = new Set([
  '/404',
  '/404.html',
  '/404/index.html',
  '/_not-found',
  '/_not-found/index.html',
]);

function ownsPath(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** Nest retains ownership of these paths even if files with those names exist. */
export function isReservedPath(path: string): boolean {
  const normalized = path.toLowerCase();
  return [healthPath, '/api', '/r'].some(prefix => ownsPath(normalized, prefix));
}

export function sendNotFoundPage(response: Response, directory: string): void {
  response
    .status(404)
    .sendFile(
      '404.html',
      { root: directory, acceptRanges: false, headers: { 'Cache-Control': 'no-cache' } },
      error => {
        if (error && !response.headersSent) {
          response.status(404).type('text/plain').send('Page not found.');
        } else if (error) {
          response.end();
        }
      },
    );
}

export function serveSite(
  directory: string,
  options: { hiddenPaths?: readonly string[] } = {},
): RequestHandler {
  const hidden = (options.hiddenPaths ?? []).map(path => path.toLowerCase());
  const serve = express.static(directory, {
    redirect: false,
    maxAge: 0,
    setHeaders(response) {
      response.setHeader('Cache-Control', 'no-cache');
    },
  });

  return (request, response, next) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      next();
      return;
    }

    let path: string;
    try {
      path = decodeURIComponent(request.path);
    } catch {
      next();
      return;
    }

    if (isReservedPath(path) || ownsPath(path.toLowerCase(), hashedAssetsPath)) {
      next();
      return;
    }

    const exportPath = normalize(path)
      .replaceAll('\\', '/')
      .replace(/\/{2,}/g, '/')
      .replace(/\/+$/, '')
      .toLowerCase();
    if (hidden.some(prefix => ownsPath(exportPath, prefix))) {
      next();
      return;
    }
    if (errorPagePaths.has(exportPath)) {
      sendNotFoundPage(response, directory);
      return;
    }

    // Next exports each page as a directory index. Accept slashless URLs too.
    const originalUrl = request.url;
    if (!path.endsWith('/') && !extname(path)) {
      request.url = originalUrl.replace(/^[^?]*/, '$&/');
    }
    serve(request, response, (error?: unknown) => {
      request.url = originalUrl;
      next(error);
    });
  };
}

export function isAssetPath(path: string): boolean {
  const extension = extname(path);
  return (
    ownsPath(path, '/_next') || (extension !== '' && extension !== '.html' && extension !== '.htm')
  );
}
