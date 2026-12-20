import type { ReactNode } from 'react';

export type PanelProps = {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
};

export function Panel({ title, description, children, className }: PanelProps) {
  return (
    <section className={['panel', className].filter(Boolean).join(' ')}>
      <div className="panel__header">
        <h2 className="panel__title">{title}</h2>
        {description && <p className="panel__description">{description}</p>}
      </div>
      {children}
    </section>
  );
}
