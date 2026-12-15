import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const DEFAULT_API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:5000/api' : 'http://localhost:5000/api');

const TOKEN_KEY = 'student_jwt_token';
const API_URL_KEY = 'student_custom_api_url';

export async function getApiUrl(): Promise<string> {
  const custom = await SecureStore.getItemAsync(API_URL_KEY);
  return custom?.trim() || DEFAULT_API_URL;
}

export async function setCustomApiUrl(url: string | null): Promise<void> {
  const cleaned = url?.trim().replace(/\/+$/, '');
  if (cleaned) await SecureStore.setItemAsync(API_URL_KEY, cleaned);
  else await SecureStore.deleteItemAsync(API_URL_KEY);
}

export async function getStudentToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setStudentToken(token: string | null): Promise<void> {
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

function uploadFormData<T>(
  url: string,
  method: string,
  formData: FormData,
  token: string | null
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.onload = () => {
      let data: any = {};
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
      } else {
        reject(new Error(data.error || `Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file'));
    xhr.ontimeout = () => reject(new Error('Upload timed out'));
    xhr.send(formData);
  });
}

let unauthorizedHandler: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void) {
  unauthorizedHandler = handler;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const [token, baseUrl] = await Promise.all([getStudentToken(), getApiUrl()]);
  if (options.body instanceof FormData) {
    // Expo SDK 57's global fetch rejects RN's { uri, name, type } FormData parts;
    // XMLHttpRequest uses React Native's native Networking multipart uploader.
    return uploadFormData<T>(`${baseUrl}${path}`, options.method || 'POST', options.body, token);
  }

  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/student/auth/login') && !path.startsWith('/student/auth/forgot-password')) {
      await setStudentToken(null);
      unauthorizedHandler?.();
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const studentApi = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
};
