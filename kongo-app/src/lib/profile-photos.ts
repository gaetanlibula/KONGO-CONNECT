import { createClient } from '@/lib/supabase';

export async function uploadProfilePhoto(
  userId: string,
  file: File,
  kind: 'avatar' | 'cover'
) {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Maximum 10 Mo par photo.');
  }

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Format non autorisé.');
  }

  const supabase = createClient();

  const extensions: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
  };

  const path = `${userId}/${kind}-${crypto.randomUUID()}.${extensions[file.type]}`;

  const { error } = await supabase.storage
    .from('kc-avatars')
    .upload(path, file, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false
    });

  if (error) throw error;

  return path;
}

export async function removeProfilePhoto(path: string) {
  const supabase = createClient();

  const { error } = await supabase.storage
    .from('kc-avatars')
    .remove([path]);

  if (error) throw error;
}
