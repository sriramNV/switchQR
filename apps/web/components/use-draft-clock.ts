'use client';

import { useEffect, useRef, useState } from 'react';
import { EDITABLE_DRAFT_LIFETIME_MS } from '../lib/editable-draft';

/** Tracks the draft deadline and a one second clock for the remaining time label. */
export function useDraftClock(trackedStartedAt: number | null, expire: () => void): number {
  const [clock, setClock] = useState(() => Date.now());
  const expireRef = useRef(expire);
  expireRef.current = expire;

  useEffect(() => {
    if (!trackedStartedAt) return;
    const remaining = trackedStartedAt + EDITABLE_DRAFT_LIFETIME_MS - Date.now();
    if (remaining <= 0) {
      expireRef.current();
      return;
    }
    const timer = window.setTimeout(() => {
      expireRef.current();
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [trackedStartedAt]);

  useEffect(() => {
    if (!trackedStartedAt) return;
    setClock(Date.now());
    const tick = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [trackedStartedAt]);

  return clock;
}
