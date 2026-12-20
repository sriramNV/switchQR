import { HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { StorageError } from '../../db/domain/rules.js';

export const demoCookieName = 'switchqr_demo_session';
export const DEMO_SETTINGS = Symbol('DEMO_SETTINGS');

export interface DemoHttpSettings {
  publicOrigin: string;
}

export function noStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}

export function assertDemoOrigin(request: Request, publicOrigin: string): void {
  if (request.headers.origin !== publicOrigin) {
    throw new HttpException(
      { code: 'FORBIDDEN', message: 'Request origin does not match this demo.' },
      HttpStatus.FORBIDDEN,
    );
  }
}

export function readDemoCookie(request: Request): string | undefined {
  const header = request.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0 || part.slice(0, index).trim() !== demoCookieName) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function setDemoCookie(res: Response, publicOrigin: string, token: string): void {
  res.cookie(demoCookieName, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: publicOrigin.startsWith('https://'),
    path: '/',
    maxAge: 8 * 60 * 60 * 1000,
  });
}

export function clearDemoCookie(res: Response, publicOrigin: string): void {
  res.clearCookie(demoCookieName, {
    httpOnly: true,
    sameSite: 'strict',
    secure: publicOrigin.startsWith('https://'),
    path: '/',
  });
}

export function invalid(message: string): HttpException {
  return new HttpException({ code: 'INVALID_INPUT', message }, HttpStatus.BAD_REQUEST);
}

export function unauthorized(): HttpException {
  return new HttpException(
    { code: 'UNAUTHENTICATED', message: 'Enter the demo workspace to continue.' },
    HttpStatus.UNAUTHORIZED,
  );
}

export function storageError(error: unknown, invalidMessage?: string): HttpException {
  if (error instanceof StorageError) {
    if (error.code === 'UNAUTHENTICATED') return unauthorized();
    if (error.code === 'INVALID_INPUT' && invalidMessage) return invalid(invalidMessage);
  }
  return new HttpException(
    { code: 'STORAGE_UNAVAILABLE', message: 'Demo storage is unavailable. Try again.' },
    HttpStatus.SERVICE_UNAVAILABLE,
  );
}
