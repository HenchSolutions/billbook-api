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

/**
 * Delete a file from Supabase Storage.
 */
export async function deleteFile(path: string): Promise<void> {
  const client = getClient();
  if (!client) return;

  const { error } = await client.storage.from(config.supabaseStorageBucket).remove([path]);

  if (error) throw new Error(`Storage delete failed: ${error.message}`);
}
