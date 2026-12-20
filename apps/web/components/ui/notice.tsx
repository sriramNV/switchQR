import type { ReactNode } from 'react';
import { AlertTriangleIcon, CheckCircleIcon, InfoIcon, XCircleIcon } from './icons';
import type { Tone } from './status-badge';

const icons = {
  info: InfoIcon,
  success: CheckCircleIcon,
  warning: AlertTriangleIcon,
  error: XCircleIcon,
} as const;

export type NoticeProps = {
  tone?: Exclude<Tone, 'neutral'>;
  title: string;
  children?: ReactNode;
};

export function Notice({ tone = 'info', title, children }: NoticeProps) {
  const Icon = icons[tone];
  return (
    <div className={`notice notice--${tone}`} role={tone === 'error' ? 'alert' : undefined}>
      <Icon className="notice__icon" />
      <div className="notice__content">
        <p className="notice__title">{title}</p>
        {children && <div className="notice__body">{children}</div>}
      </div>
    </div>
  );
}
