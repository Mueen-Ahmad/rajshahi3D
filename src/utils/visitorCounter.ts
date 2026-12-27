export type VisitorCountStatus = 'loading' | 'ok' | 'error';

export interface VisitorCountResult {
  status: 'ok' | 'error';
  count: number | null;
}

export const VISITOR_NAMESPACE = 'lalon-shah-mukto-moncho-a7cbbc15';
export const VISITOR_KEY = 'visits';
export const VISITOR_SESSION_KEY = 'lsmm_visitor_counted';

const REQUEST_TIMEOUT_MS = 25000;

let inFlightPromise: Promise<VisitorCountResult> | null = null;
let cachedResult: VisitorCountResult | null = null;

export function buildVisitorEndpoint(
  alreadyCountedInSession: boolean,
  namespace: string = VISITOR_NAMESPACE,
  key: string = VISITOR_KEY
): string {
  const action = alreadyCountedInSession ? 'get' : 'hit';
  return `https://abacus.jasoncameron.dev/${action}/${encodeURIComponent(namespace)}/${encodeURIComponent(key)}`;
}

export function parseVisitorResponse(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const value = (payload as { value?: unknown }).value;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.floor(value);
}

export function formatVisitorCount(
  count: number | null,
  status: VisitorCountStatus
): string {
  if (status === 'loading') return '...';
  if (status === 'ok' && count !== null) {
    return count.toLocaleString('en-US');
  }
  return '—';
}

function readSessionFlag(): boolean {
  try {
    return window.sessionStorage.getItem(VISITOR_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSessionFlag(): void {
  try {
    window.sessionStorage.setItem(VISITOR_SESSION_KEY, '1');
  } catch {
    // Ignore storage errors in restricted iframes
  }
}

export function fetchVisitorCount(): Promise<VisitorCountResult> {
  if (cachedResult && cachedResult.status === 'ok') {
    return Promise.resolve(cachedResult);
  }
  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async (): Promise<VisitorCountResult> => {
    const alreadyCounted = readSessionFlag();
    const url = buildVisitorEndpoint(alreadyCounted);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });

      if (!response.ok) {
        return { status: 'error', count: null };
      }

      const data: unknown = await response.json();
      const parsed = parseVisitorResponse(data);
      if (parsed === null) {
        return { status: 'error', count: null };
      }

      if (!alreadyCounted) {
        writeSessionFlag();
      }

      const result: VisitorCountResult = { status: 'ok', count: parsed };
      cachedResult = result;
      return result;
    } catch {
      return { status: 'error', count: null };
    } finally {
      window.clearTimeout(timer);
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}
