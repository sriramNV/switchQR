import { demoSessionPath } from '@switchqr/shared';

export type DemoAvailability = 'available' | 'unavailable' | 'error';

let cached: Promise<DemoAvailability> | undefined;

const MARKER_TIMEOUT_MS = 10_000;

async function fetchAvailability(): Promise<DemoAvailability> {
  try {
    const response = await fetch(demoSessionPath, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(MARKER_TIMEOUT_MS),
    });
    await response.body?.cancel().catch(() => undefined);
    if (response.status === 204) return 'available';
    if (response.status >= 500 || response.status === 408 || response.status === 429) {
      return 'error';
    }
    return 'unavailable';
  } catch {
    return 'error';
  }
}

/** Check the demo marker. Pass force to retry after a cached result. */
export function checkDemoAvailability(force = false): Promise<DemoAvailability> {
  if (force || !cached) {
    const request = fetchAvailability().then(result => {
      // A transient failure must not hide demo entry until a forced retry or reload.
      if (result === 'error' && cached === request) cached = undefined;
      return result;
    });
    cached = request;
  }
  return cached;
}
