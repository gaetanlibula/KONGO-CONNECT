import { NextResponse } from 'next/server';
import { createHash, randomUUID } from 'node:crypto';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/auth-server';


const MAX_SIZE = 20 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError
    } = await supabase.auth.getUser();

    if (authError || !user || !user.email_confirmed_at) {
      return NextResponse.json(
        { error: 'Connexion obligatoire.' },
        { status: 401 }
      );
    }

    const origin = request.headers.get('origin');

    console.info('DIAGNOSTIC_ORIGINE_KONGO', {
      origin,
      serverOrigin: new URL(request.url).origin,
      host: request.headers.get('host'),
      forwardedHost: request.headers.get('x-forwarded-host'),
      forwardedProto: request.headers.get('x-forwarded-proto'),
      fetchSite: request.headers.get('sec-fetch-site')
    });


    const allowedOrigins = new Set([
      new URL(request.url).origin,
      'https://super-duper-space-dollop-jrgr5ppg5qqqc5gg-3000.app.github.dev'
    ]);

    if (!origin || !allowedOrigins.has(origin)) {
      return NextResponse.json(
        { error: 'Origine de la requête non autorisée.' },
        { status: 403 }
      );
    }

    const length = Number(request.headers.get('content-length'));

    if (length > MAX_SIZE + 65536) {
      return NextResponse.json(
        { error: 'Fichier trop volumineux.' },
        { status: 413 }
      );
    }

    const form = await request.formData();

    const file = form.get('file');
    const projectId = String(form.get('projectId') || '');

    if (!(file instanceof File) ||
        file.size === 0 ||
        file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: 'Fichier invalide. Maximum 20 Mo.' },
        { status: 400 }
      );
    }

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id,owner_id')
      .eq('id', projectId)
      .eq('owner_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json(
        { error: 'Projet inaccessible.' },
        { status: 403 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());

    let extension = '';
    let mime = '';

    if (bytes.subarray(0, 5).toString() === '%PDF-') {
      extension = 'pdf';
      mime = 'application/pdf';
    } else if (
      bytes.subarray(0, 8).equals(
        Buffer.from([137,80,78,71,13,10,26,10])
      )
    ) {
      extension = 'png';
      mime = 'image/png';
    } else if (
      bytes[0] === 255 &&
      bytes[1] === 216 &&
      bytes[2] === 255
    ) {
      extension = 'jpg';
      mime = 'image/jpeg';
    } else if (
      bytes.subarray(0, 4).toString() === 'RIFF' &&
      bytes.subarray(8, 12).toString() === 'WEBP'
    ) {
      extension = 'webp';
      mime = 'image/webp';
    } else {
      return NextResponse.json(
        { error: 'Formats autorisés : PDF, PNG, JPEG et WebP.' },
        { status: 400 }
      );
    }

    const secret = process.env.SUPABASE_SERVER_SECRET;

    if (!secret) {
      return NextResponse.json(
        { error: 'Service de dépôt non configuré.' },
        { status: 503 }
      );
    }

    const admin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      secret,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    );

    const sha256 = createHash('sha256')
      .update(bytes)
      .digest('hex');

    const path =
      `${user.id}/${projectId}/${randomUUID()}.${extension}`;

    const { error: uploadError } = await admin.storage
      .from('kc-project-vault')
      .upload(path, bytes, {
        contentType: mime,
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { data: deposit, error: depositError } = await admin
      .from('project_deposits')
      .insert({
        project_id: projectId,
        owner_id: user.id,
        filename: file.name.slice(0, 250),
        object_path: path,
        mime_type: mime,
        file_size: bytes.length,
        sha256
      })
      .select('id,created_at,sha256,filename')
      .single();

    if (depositError) {
      const { error: cleanupError } = await admin.storage
        .from('kc-project-vault')
        .remove([path]);

      if (cleanupError) {
        console.warn('Nettoyage du dépôt incomplet.');
      }

      throw depositError;
    }

    return NextResponse.json(deposit, { status: 201 });

  } catch (error) {
    console.warn(
      'KONGO_VAULT_ERROR',
      error instanceof Error
        ? error.message
        : String(error)
    );

    return NextResponse.json(
      { error: 'Impossible de sécuriser ce dépôt.' },
      { status: 500 }
    );
  }
}
