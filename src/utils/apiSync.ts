/**
 * Frontend <-> Express API state synchronization helper.
 * Uses VITE_API_URL when configured, http://localhost:4000 in local dev,
 * or same-origin '' in production. Falls back silently to localStorage when offline.
 */
export function getApiBase(): string {
  const configured = import.meta.env.VITE_API_URL;
  if (configured) return configured.replace(/\/+$/, '');
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return 'http://localhost:4000';
  }
  return '';
}

export async function fetchServerState(): Promise<Record<string, unknown> | null> {
  try {
    const resp = await fetch(`${getApiBase()}/api/state`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { ok?: boolean; state?: Record<string, unknown> };
    if (data && data.ok && data.state && typeof data.state === 'object') {
      return data.state;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveServerStateKey(key: string, value: unknown): Promise<boolean> {
  try {
    const resp = await fetch(`${getApiBase()}/api/state/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function resetServerState(): Promise<boolean> {
  try {
    const resp = await fetch(`${getApiBase()}/api/state/reset`, {
      method: 'POST',
    });
    return resp.ok;
  } catch {
    return false;
  }
}
