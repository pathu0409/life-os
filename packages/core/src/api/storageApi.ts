import type { SupabaseClient } from './supabaseClient';

const AVATAR_BUCKET = 'avatars';

function avatarPath(userId: string): string {
  return `${userId}/avatar`;
}

/** Uploads (or replaces) the current user's avatar photo at a fixed path — re-upload always overwrites, no orphan files. */
export async function uploadAvatar(
  client: SupabaseClient,
  userId: string,
  blob: Blob,
  contentType: string
): Promise<string> {
  const path = avatarPath(userId);
  const { error } = await client.storage.from(AVATAR_BUCKET).upload(path, blob, { upsert: true, contentType });
  if (error) throw error;
  return path;
}

/** Public URL for a stored avatar path (the bucket is public-read; writes are still owner-only via RLS). */
export function getAvatarPublicUrl(client: SupabaseClient, path: string): string {
  return client.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function deleteAvatar(client: SupabaseClient, userId: string): Promise<void> {
  const { error } = await client.storage.from(AVATAR_BUCKET).remove([avatarPath(userId)]);
  if (error) throw error;
}
