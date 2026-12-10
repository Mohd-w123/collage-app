const API_BASE = '/api';

type LoadingListener = (activeCount: number) => void;
const loadingListeners = new Set<LoadingListener>();
let activeRequestCount = 0;

function notifyLoadingListeners() {
  loadingListeners.forEach((listener) => listener(activeRequestCount));
}

export function subscribeApiLoading(listener: LoadingListener): () => void {
  loadingListeners.add(listener);
  listener(activeRequestCount);
  return () => {
    loadingListeners.delete(listener);
  };
}

export function getAdminToken(): string | null {
  return localStorage.getItem('admin_token');
}

export function setAdminToken(token: string | null) {
  if (token) localStorage.setItem('admin_token', token);
  else localStorage.removeItem('admin_token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  activeRequestCount += 1;
  notifyLoadingListeners();
  try {
    const token = getAdminToken();
    const headers = new Headers(options.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};

    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data as T;
  } finally {
    activeRequestCount = Math.max(0, activeRequestCount - 1);
    notifyLoadingListeners();
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

export function authenticatedFileUrl(path: string): string {
  const token = getAdminToken() || '';
  return `${API_BASE}${path}?token=${encodeURIComponent(token)}`;
}
