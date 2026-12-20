import type { ReactNode } from 'react';
import { QrCornerIcon } from './icons';
import { StatusBadge } from './status-badge';

export type QRPreviewProps = {
  children?: ReactNode;
  caption?: string;
};

export function QRPreview({ children, caption }: QRPreviewProps) {
  return (
    <figure className="qr-preview">
      <div className="qr-preview__canvas">
        {children ?? (
          <div className="qr-preview__placeholder">
            <QrCornerIcon className="qr-preview__icon" />
            <p className="qr-preview__title">Preview placeholder</p>
            <p className="qr-preview__text">
              The encoded QR code will appear here once QR generation is connected.
            </p>
          </div>
        )}
      </div>
      <figcaption className="qr-preview__caption">
        <StatusBadge tone="info">Illustrative preview</StatusBadge>
        <span>{caption ?? 'Download stays disabled until QR generation is available.'}</span>
      </figcaption>
    </figure>
  );
}
