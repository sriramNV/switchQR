import type { ReactNode } from 'react';
import { AlertTriangleIcon, CheckCircleIcon, CircleIcon, InfoIcon, XCircleIcon } from './icons';

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

const icons = {
  neutral: CircleIcon,
  info: InfoIcon,
  success: CheckCircleIcon,
  warning: AlertTriangleIcon,
  error: XCircleIcon,
} as const;

export function StatusBadge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const Icon = icons[tone];
  return (
    <span className={`status-badge status-badge--${tone}`}>
      <Icon />
      <span>{children}</span>
    </span>
  );
}
