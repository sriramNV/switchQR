'use client';

import { useEffect, useRef, useState } from 'react';
import { checkDemoAvailability, type DemoAvailability } from '../lib/demo-availability';

export function useDemoAvailability() {
  const [demoAvailability, setDemoAvailabilityState] = useState<DemoAvailability | 'loading'>(
    'loading',
  );
  const demoAvailabilityRef = useRef<DemoAvailability | 'loading'>('loading');
  const availabilitySeq = useRef(0);

  const setAvailability = (next: DemoAvailability | 'loading') => {
    demoAvailabilityRef.current = next;
    setDemoAvailabilityState(next);
  };

  useEffect(() => {
    let active = true;
    const check = (force = false) => {
      const seq = ++availabilitySeq.current;
      void checkDemoAvailability(force).then(result => {
        if (active && seq === availabilitySeq.current) setAvailability(result);
      });
    };
    check();
    const retryIfUnavailable = () => {
      if (demoAvailabilityRef.current === 'error') check();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') retryIfUnavailable();
    };
    window.addEventListener('focus', retryIfUnavailable);
    window.addEventListener('pageshow', retryIfUnavailable);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.removeEventListener('focus', retryIfUnavailable);
      window.removeEventListener('pageshow', retryIfUnavailable);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const retryDemoAvailability = () => {
    setAvailability('loading');
    const seq = ++availabilitySeq.current;
    void checkDemoAvailability(true).then(result => {
      if (seq === availabilitySeq.current) setAvailability(result);
    });
  };

  return { demoAvailability, availabilitySeq, setAvailability, retryDemoAvailability };
}
