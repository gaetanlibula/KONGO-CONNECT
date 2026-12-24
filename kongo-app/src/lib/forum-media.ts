import { createClient } from '@/lib/supabase';

export const MAX_ATTACHMENTS = 5;

const MB = 1024 * 1024;

const FORMATS: Record<string, {
  bucket: string;
  extension: string;
  max: number;
}> = {
  'image/jpeg': {
    bucket: 'kc-forum-images', extension: 'jpg', max: 10
  },
  'image/png': {
    bucket: 'kc-forum-images', extension: 'png', max: 10
  },
  'image/webp': {
    bucket: 'kc-forum-images', extension: 'webp', max: 10
  },
  'video/mp4': {
    bucket: 'kc-forum-videos', extension: 'mp4', max: 50
  },
  'video/webm': {
    bucket: 'kc-forum-videos', extension: 'webm', max: 50
  },
  'application/pdf': {
    bucket: 'kc-forum-documents', extension: 'pdf', max: 20
  },
  'audio/webm': {
    bucket: 'kc-forum-audio', extension: 'webm', max: 10
  },
  'audio/mpeg': {
    bucket: 'kc-forum-audio', extension: 'mp3', max: 10
  },
  'audio/mp4': {
    bucket: 'kc-forum-audio', extension: 'm4a', max: 10
  },
  'audio/ogg': {
    bucket: 'kc-forum-audio', extension: 'ogg', max: 10
  },
  'audio/wav': {
    bucket: 'kc-forum-audio', extension: 'wav', max: 10
  }
};

export function validateForumMedia(
  file: File,
  isReply: boolean
) {
  const mime = file.type.split(';')[0].toLowerCase();
  const format = FORMATS[mime];

  if (!format) {
    throw new Error('Format de fichier non autorisé.');
  }

  if (mime.startsWith('audio/') && !isReply) {
    throw new Error(
      'Les fichiers audio sont réservés aux commentaires.'
    );
  }


  if (mime === 'application/pdf' && isReply) {
    throw new Error(
      'Les PDF sont réservés aux publications.'
    );
  }

  if (file.size === 0) {
    throw new Error('Ce fichier est vide.');
  }

  if (file.size > format.max * MB) {
    throw new Error(
      `Taille maximale : ${format.max} Mo.`
    );
  }

  return { ...format, mime };
}

export type ForumMedia = {
  id: string;
  post_id: string;
  bucket_id: string;
  object_path: string;
  filename: string;
  mime_type: string;
  position: number;
};


async function validateCommentVideo(file: File) {
  const url = URL.createObjectURL(file);

  try {
    const duration = await new Promise<number>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';

      const timer = window.setTimeout(() => {
        video.removeAttribute('src');
        video.load();
        reject(new Error('Vidéo illisible.'));
      }, 10000);

      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve(video.duration);
      };

      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Vidéo illisible.'));
      };

      video.src = url;
    });

    if (!Number.isFinite(duration) || duration > 30) {
      throw new Error(
        'Une vidéo de commentaire ne doit pas dépasser 30 secondes.'
      );
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadForumMedia(
  file: File,
  userId: string,
  forumId: string,
  postId: string,
  position: number,
  isReply: boolean
) {
  const format = validateForumMedia(file, isReply);

  if (isReply && format.mime.startsWith('video/')) {
    await validateCommentVideo(file);
  }

  if (!Number.isInteger(position) ||
      position < 1 || position > MAX_ATTACHMENTS) {
    throw new Error('Maximum cinq pièces jointes.');
  }

  const supabase = createClient();

  const path =
    `${userId}/${forumId}/${crypto.randomUUID()}.${format.extension}`;

  const { error: uploadError } = await supabase.storage
    .from(format.bucket)
    .upload(path, file, {
      contentType: format.mime,
      upsert: false
    });

  if (uploadError) throw uploadError;

  const { error } = await supabase
    .from('community_post_media')
    .insert({
      post_id: postId,
      bucket_id: format.bucket,
      object_path: path,
      filename: file.name,
      mime_type: format.mime,
      position
    });

  if (error) throw error;
}

export async function getForumMediaUrl(
  media: ForumMedia
) {
  const supabase = createClient();

  const { data, error } = await supabase.storage
    .from(media.bucket_id)
    .createSignedUrl(media.object_path, 300);

  if (error) throw error;

  return data.signedUrl;
}
