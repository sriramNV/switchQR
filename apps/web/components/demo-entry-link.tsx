'use client';

import { demoSessionPath } from '@switchqr/shared';
import { useEffect, useState, type ReactNode } from 'react';

let availability: Promise<boolean> | undefined;

function demoAvailable(): Promise<boolean> {
  availability ??= fetch(demoSessionPath, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  })
    .then(response => response.status === 204)
    .catch(() => false);
  return availability;
}

/** Renders the demo link only when the demo marker endpoint answers. */
export function DemoEntryLink({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    void demoAvailable().then(value => {
      if (active) setAvailable(value);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!available) return null;
  return (
    <a className={className} href="/demo/">
      {children}
    </a>
  );
}
