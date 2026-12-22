import QRCodeStyling from 'qr-code-styling';

export type QrFormat = 'png' | 'svg';
export type QrSize = 512 | 1024 | 2048;

export type AddressValidation =
  { status: 'empty' } | { status: 'invalid'; message: string } | { status: 'valid'; value: string };

export const DEFAULT_FORMAT: QrFormat = 'png';
export const DEFAULT_SIZE: QrSize = 1024;
export const QR_SIZES: readonly QrSize[] = [512, 1024, 2048];

export const INVALID_ADDRESS_MESSAGE =
  'Enter a full http:// or https:// web address, like https://example.com/menu.';

export const CAPACITY_MESSAGE =
  'This address is too long to fit in a QR code. Shorten it and try again.';

export const RENDER_FAILURE_MESSAGE = 'The QR code could not be generated. Try again.';

export const EXPORT_FAILURE_MESSAGE = 'The QR code could not be downloaded. Try again.';

const WRAPPER_VIEWBOX = '0 0 29 29';
const WRAPPER_SIZE = 1024;
const QUIET_ZONE = 4;
const INNER_SIZE = 21;
const RENDER_SIZE = 177;
const SVG_NS = 'http://www.w3.org/2000/svg';
// Version 40 M capacities for the renderer's auto-detected modes.
const MAX_NUMERIC = 5596;
const MAX_ALPHANUMERIC = 3391;
const MAX_BYTE = 2331;
const ALPHANUMERIC = /^[0-9A-Z $%*+\-./:]+$/;

export class QrCapacityError extends Error {
  constructor() {
    super(CAPACITY_MESSAGE);
    this.name = 'QrCapacityError';
  }
}

export class QrRenderError extends Error {
  constructor() {
    super(RENDER_FAILURE_MESSAGE);
    this.name = 'QrRenderError';
  }
}

export class QrExportError extends Error {
  constructor() {
    super(EXPORT_FAILURE_MESSAGE);
    this.name = 'QrExportError';
  }
}

function invalid(): AddressValidation {
  return { status: 'invalid', message: INVALID_ADDRESS_MESSAGE };
}

/** Trim and validate a literal http(s) address without normalizing the encoded value. */
export function validateAddress(raw: string): AddressValidation {
  const value = raw.trim();
  if (!value) return { status: 'empty' };
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f-\u009f\\]/.test(value)) return invalid();
  const prefix = /^(https?):\/\//i.exec(value);
  if (!prefix) return invalid();
  const authority = value.slice(prefix[0].length);
  if (!authority || /^[/?#]/.test(authority)) return invalid();
  const authorityEnd = authority.search(/[/?#]/);
  const hostPart = authorityEnd === -1 ? authority : authority.slice(0, authorityEnd);
  if (hostPart.includes('@')) return invalid();
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return invalid();
  }
  if (!/^https?:$/.test(parsed.protocol)) return invalid();
  if (!parsed.hostname) return invalid();
  if (parsed.username || parsed.password) return invalid();
  return { status: 'valid', value };
}

export function exceedsQrCapacity(value: string): boolean {
  if (value.length > MAX_NUMERIC) return true;
  const byteLength = new TextEncoder().encode(value).length;
  if (byteLength > MAX_NUMERIC) return true;
  const limit = /^[0-9]+$/.test(value)
    ? MAX_NUMERIC
    : ALPHANUMERIC.test(value)
      ? MAX_ALPHANUMERIC
      : MAX_BYTE;
  return byteLength > limit;
}

function utf8ByteString(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let result = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    result += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return result;
}

function isCapacityFailure(error: unknown): boolean {
  const text =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? `${error.name} ${error.message}`
        : '';
  return /code length overflow|too (?:long|large)/i.test(text);
}

/**
 * Build the 29 module wrapper around the renderer's SVG symbol.
 * The 21 module code area keeps a conservative four module quiet zone.
 */
export async function renderQrSvg(value: string): Promise<string> {
  try {
    if (exceedsQrCapacity(value)) throw new QrCapacityError();
    const qr = new QRCodeStyling({
      type: 'svg',
      shape: 'square',
      width: RENDER_SIZE,
      height: RENDER_SIZE,
      margin: 0,
      // The renderer's byte mode truncates UTF-16 code units, so supply UTF-8 bytes as Latin-1 characters.
      data: utf8ByteString(value),
      qrOptions: { typeNumber: 0, errorCorrectionLevel: 'M' },
      dotsOptions: { type: 'square', color: '#000000' },
      backgroundOptions: { color: '' },
    });
    const raw = await qr.getRawData('svg');
    if (!(raw instanceof Blob) || raw.size === 0) throw new QrRenderError();
    const rawText = await raw.text();
    const parsed = new DOMParser().parseFromString(rawText, 'image/svg+xml');
    if (parsed.querySelector('parsererror')) throw new QrRenderError();
    const symbol = parsed.documentElement;
    if (symbol.localName !== 'svg' || symbol.namespaceURI !== SVG_NS) {
      throw new QrRenderError();
    }

    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = 0;
    let maxY = 0;
    for (const rect of symbol.querySelectorAll('clipPath rect')) {
      const x = Number(rect.getAttribute('x'));
      const y = Number(rect.getAttribute('y'));
      const width = Number(rect.getAttribute('width'));
      const height = Number(rect.getAttribute('height'));
      if (![x, y, width, height].every(Number.isFinite)) throw new QrRenderError();
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + width);
      maxY = Math.max(maxY, y + height);
    }
    const symbolWidth = maxX - minX;
    const symbolHeight = maxY - minY;
    if (symbolWidth <= 0 || symbolWidth !== symbolHeight) throw new QrRenderError();

    const wrapper = document.createElementNS(SVG_NS, 'svg');
    wrapper.setAttribute('xmlns', SVG_NS);
    wrapper.setAttribute('viewBox', WRAPPER_VIEWBOX);
    wrapper.setAttribute('width', String(WRAPPER_SIZE));
    wrapper.setAttribute('height', String(WRAPPER_SIZE));
    wrapper.setAttribute('role', 'img');
    wrapper.setAttribute('aria-label', 'QR code');

    const paper = document.createElementNS(SVG_NS, 'rect');
    paper.setAttribute('width', '29');
    paper.setAttribute('height', '29');
    paper.setAttribute('fill', '#ffffff');

    const inner = document.importNode(symbol, true);
    inner.setAttribute('aria-hidden', 'true');
    inner.setAttribute('focusable', 'false');
    inner.setAttribute('viewBox', `${minX} ${minY} ${symbolWidth} ${symbolHeight}`);
    inner.setAttribute('x', String(QUIET_ZONE));
    inner.setAttribute('y', String(QUIET_ZONE));
    inner.setAttribute('width', String(INNER_SIZE));
    inner.setAttribute('height', String(INNER_SIZE));

    wrapper.append(paper, inner);
    return new XMLSerializer().serializeToString(wrapper);
  } catch (error) {
    if (error instanceof QrCapacityError || error instanceof QrRenderError) throw error;
    if (isCapacityFailure(error)) throw new QrCapacityError();
    throw new QrRenderError();
  }
}

export type QrExport = {
  blob: Blob;
  fileName: 'switchqr.png' | 'switchqr.svg';
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new QrExportError());
    image.src = url;
  });
}

/** Create the downloaded file from the current SVG wrapper and selection. */
export async function createQrExport(
  svg: string,
  format: QrFormat,
  size: QrSize,
): Promise<QrExport> {
  if (format === 'svg') {
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    if (blob.size === 0) throw new QrExportError();
    return { blob, fileName: 'switchqr.svg' };
  }

  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = await loadImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new QrExportError();
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.drawImage(image, 0, 0, size, size);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob || blob.type !== 'image/png' || blob.size === 0) {
      throw new QrExportError();
    }
    return { blob, fileName: 'switchqr.png' };
  } catch (error) {
    if (error instanceof QrExportError) throw error;
    throw new QrExportError();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Trigger a browser download with a fixed filename and revoke the object URL after use. */
export function triggerDownload(blob: Blob, fileName: QrExport['fileName']): void {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export function formatSummary(format: QrFormat, size: QrSize): string {
  return format === 'svg' ? 'SVG, scalable' : `PNG, ${size} × ${size} px`;
}
