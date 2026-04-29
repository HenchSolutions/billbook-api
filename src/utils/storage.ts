import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { config } from "../config.js";

let supabase: SupabaseClient | null = null;

/**
 * Get or lazily initialise the Supabase client.
 * Returns null if Supabase config is not provided (allows graceful degradation).
 */
function getClient(): SupabaseClient | null {
  if (supabase) return supabase;
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) return null;
  supabase = createClient(config.supabaseUrl, config.supabaseServiceRoleKey);
  return supabase;
}

/**
 * Upload a file (PDF / CSV) to Supabase Storage.
 * @returns The storage path on success, null if storage is not configured.
 */
export async function uploadFile(
  path: string,
  data: Buffer | Uint8Array,
  contentType: string = "application/pdf"
): Promise<string | null> {
  const client = getClient();
  if (!client) return null;

  const { error } = await client.storage
    .from(config.supabaseStorageBucket)
    .upload(path, data, { contentType, upsert: true });

  if (error) throw new Error(`Storage upload failed: ${error.message}`);
  return path;
}

/**
 * Generate a signed download URL valid for the given duration (seconds).
 * @returns A signed URL string, or null if storage is not configured.
 */
export async function getSignedUrl(
  path: string,
  expiresInSeconds: number = 3600
): Promise<string | null> {
  const client = getClient();
  if (!client) return null;

  const { data, error } = await client.storage
    .from(config.supabaseStorageBucket)
    .createSignedUrl(path, expiresInSeconds);

  if (error) throw new Error(`Signed URL generation failed: ${error.message}`);
  return data.signedUrl;
}

const ABSOLUTE_URL = /^https?:\/\//i;

/**
 * Value suitable for `img src` in generated HTML: absolute URLs are unchanged;
 * storage bucket paths get a signed URL (long TTL for invoice/PDF embeds).
 */
export async function resolveAssetUrlForHtml(
  stored: string | null | undefined,
  expiresInSeconds: number = 60 * 60 * 24 * 7
): Promise<string | null> {
  const raw = (stored ?? "").trim();
  if (!raw) return null;
  if (ABSOLUTE_URL.test(raw) || raw.startsWith("data:")) return raw;
  try {
    const signed = await getSignedUrl(raw, expiresInSeconds);
    return signed ?? null;
  } catch {
    return null;
  }
}

/**
 * Download a text file from storage and return UTF-8 contents.
 */
export async function readTextFile(path: string): Promise<string | null> {
  const client = getClient();
  if (!client) return null;

  const { data, error } = await client.storage.from(config.supabaseStorageBucket).download(path);
  if (error) throw new Error(`Storage download failed: ${error.message}`);
  return data.text();
}
