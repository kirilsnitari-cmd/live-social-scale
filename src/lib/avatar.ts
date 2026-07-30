import { supabase } from "@/integrations/supabase/client";

/**
 * Avatars live in a private bucket, so a stored path has to be signed before it
 * can be rendered. External URLs (Google OAuth pictures) pass through as-is.
 */
export async function resolveAvatar(value: string | null | undefined): Promise<string | null> {
  if (!value) return null;
  if (/^https?:\/\//.test(value)) return value;
  const { data } = await supabase.storage.from("avatars").createSignedUrl(value, 60 * 60);
  return data?.signedUrl ?? null;
}

export async function resolveAvatars(
  values: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  await Promise.all(
    [...new Set(values.filter(Boolean) as string[])].map(async (value) => {
      const url = await resolveAvatar(value);
      if (url) out.set(value, url);
    }),
  );
  return out;
}

/** Uploads a profile photo and returns the storage path to persist. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, file, { upsert: true, contentType: file.type });
  if (error) throw error;
  return path;
}
