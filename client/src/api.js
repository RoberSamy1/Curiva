import { useCallback, useEffect, useState } from 'react';

export async function api(path, { method = 'GET', body, signal } = {}) {
  const form = body instanceof FormData;
  const response = await fetch(`/api/v1${path}`, {
    method, signal, headers: body === undefined || form ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined || form ? body : JSON.stringify(body),
  });
  if (response.status === 204) return null;
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw Object.assign(new Error(result?.error ?? 'Curiva is temporarily unavailable. Please try again.'), { status: response.status });
  }
  return result;
}

export function useResource(path, scope = '') {
  const key = path ? `${scope}:${path}` : '';
  const [state, setState] = useState({ key: '', data: null, error: '', loading: false });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setState({ key, data: null, error: '', loading: true });
    api(path, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setState({ key, data, loading: false, error: '' }); },
      (error) => { if (!controller.signal.aborted) setState({ key, data: null, loading: false, error: error.message }); },
    );
    return () => controller.abort();
  }, [key, path, version]);
  if (!path || state.key !== key) return { data: null, error: '', loading: Boolean(path), reload };
  return { ...state, reload };
}
