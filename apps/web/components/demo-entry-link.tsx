'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { checkDemoAvailability } from '../lib/demo-availability';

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
    void checkDemoAvailability().then(result => {
      if (active) setAvailable(result === 'available');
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
