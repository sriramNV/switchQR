'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { EDITABLE_DRAFT_ROUTES, removeDraft } from '../lib/editable-draft';

/** Clears any leftover draft when a SwitchQR page outside the draft flow opens. */
export function DraftCleanup() {
  const pathname = usePathname();
  useEffect(() => {
    if (!EDITABLE_DRAFT_ROUTES.has(pathname)) removeDraft();
  }, [pathname]);
  return null;
}
