import type { ReactNode } from 'react';
import { QrCornerIcon } from './icons';
import { StatusBadge, type Tone } from './status-badge';

export type QRPreviewProps = {
  children?: ReactNode;
  badge?: ReactNode;
  badgeTone?: Tone;
  caption?: ReactNode;
  title?: string;
  description?: string;
  live?: boolean;
};

export function QRPreview({
  children,
  badge,
  badgeTone = 'info',
  caption,
  title = 'Preview placeholder',
  description = 'The encoded QR code will appear here once QR generation is connected.',
  live = false,
}: QRPreviewProps) {
  const hasBadge = badge !== null;
  const hasCaption = hasBadge || caption !== undefined;
  return (
    <figure className="qr-preview">
      <div className="qr-preview__canvas">
        {children ?? (
          <div className="qr-preview__placeholder" role={live ? 'status' : undefined}>
            <QrCornerIcon className="qr-preview__icon" />
            <p className="qr-preview__title">{title}</p>
            <p className="qr-preview__text">{description}</p>
          </div>
        )}
      </div>
      {hasCaption && (
        <figcaption className="qr-preview__caption">
          {hasBadge && (
            <StatusBadge tone={badgeTone}>{badge ?? 'Illustrative preview'}</StatusBadge>
          )}
          {typeof caption === 'string' ? <span>{caption}</span> : caption}
        </figcaption>
      )}
    </figure>
  );
}
