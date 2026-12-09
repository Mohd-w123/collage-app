import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

function normalizeStorageKey(fileKey: string): string {
  return fileKey.split(path.sep).join('/').replace(/^\/+/, '');
}

function encodeStoragePath(fileKey: string): string {
  return normalizeStorageKey(fileKey)
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function supabaseHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: env.SUPABASE_SECRET_KEY,
    Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
    ...extra,
  };
}

/**
 * Ensures the local private upload folder exists when running with local disk storage.
 * Skips safely on read-only serverless filesystems when Supabase Storage is enabled.
 */
export function ensureLocalUploadDir(): void {
  if (env.USE_SUPABASE_STORAGE) return;
  try {
    fs.mkdirSync(env.UPLOAD_DIR_ABS, { recursive: true });
  } catch {
    // Ignore on read-only environments; handlers will surface storage errors if writes are attempted.
  }
}

export async function saveStoredFile(fileKey: string, data: Buffer, contentType: string): Promise<void> {
  const normalizedKey = normalizeStorageKey(fileKey);

  if (env.USE_SUPABASE_STORAGE) {
    const url = `${env.SUPABASE_URL.replace(/\/+$/, '')}/storage/v1/object/${encodeURIComponent(env.SUPABASE_BUCKET)}/${encodeStoragePath(normalizedKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: supabaseHeaders({
        'Content-Type': contentType,
        'x-upsert': 'true',
      }),
      body: new Uint8Array(data),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Supabase Storage upload failed (${res.status}): ${text}`);
    }
    return;
  }

  const absPath = path.resolve(env.UPLOAD_DIR_ABS, normalizedKey);
  if (!absPath.startsWith(env.UPLOAD_DIR_ABS)) {
    throw new Error('Invalid storage path');
  }
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, data);
}

export async function readStoredFile(fileKey: string): Promise<Buffer | null> {
  const normalizedKey = normalizeStorageKey(fileKey);

  if (env.USE_SUPABASE_STORAGE) {
    const url = `${env.SUPABASE_URL.replace(/\/+$/, '')}/storage/v1/object/${encodeURIComponent(env.SUPABASE_BUCKET)}/${encodeStoragePath(normalizedKey)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: supabaseHeaders(),
    });
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Supabase Storage download failed (${res.status}): ${text}`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  const absPath = path.resolve(env.UPLOAD_DIR_ABS, normalizedKey);
  if (!absPath.startsWith(env.UPLOAD_DIR_ABS) || !fs.existsSync(absPath)) {
    return null;
  }
  return fs.readFileSync(absPath);
}

export async function deleteStoredFile(fileKey: string): Promise<void> {
  const normalizedKey = normalizeStorageKey(fileKey);

  if (env.USE_SUPABASE_STORAGE) {
    const url = `${env.SUPABASE_URL.replace(/\/+$/, '')}/storage/v1/object/${encodeURIComponent(env.SUPABASE_BUCKET)}`;
    await fetch(url, {
      method: 'DELETE',
      headers: supabaseHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prefixes: [normalizedKey] }),
    }).catch(() => {});
    return;
  }

  const absPath = path.resolve(env.UPLOAD_DIR_ABS, normalizedKey);
  if (absPath.startsWith(env.UPLOAD_DIR_ABS) && fs.existsSync(absPath)) {
    fs.unlinkSync(absPath);
  }
}
