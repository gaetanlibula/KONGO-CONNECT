import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireUser, createClient } from '@/lib/auth-server';

export async function POST(request: Request) {
  const configured = (process.env.KONGO_PUBLIC_APP_URL || process.env.RENDER_EXTERNAL_URL);

  if (!configured) {
    return new Response('Configuration indisponible.', {
      status: 503
    });
  }

  const appUrl = new URL(configured);

  const origin = request.headers.get('origin');
  const codespace = process.env.CODESPACE_NAME;
  const domain =
    process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
    || 'app.github.dev';

  const trustedCodespace = Boolean(
    codespace &&
    appUrl.host === `${codespace}-3000.${domain}` &&
    origin === 'https://localhost:3000' &&
    request.headers.get('sec-fetch-site') === 'same-origin'
  );

  if (origin !== appUrl.origin && !trustedCodespace) {
    return new Response('Origine non autorisee.', {
      status: 403
    });
  }

  await requireUser();

  const form = await request.formData();
  const id = String(form.get('id') || '');
  const kind = String(form.get('kind') || '');

  if (
    form.get('confirm') !== 'on' ||
    !/^[0-9a-f-]{36}$/i.test(id)
  ) {
    return new Response('Demande invalide.', {
      status: 400
    });
  }

  const supabase = await createClient();

  if (kind === 'premium') {
    const { error } = await supabase.rpc(
      'create_premium_payment_order',
      { plan_uuid: id }
    );

    if (error) {
      return new Response('Offre indisponible.', {
        status: 400
      });
    }

  } else if (kind === 'descente') {
    const { error } = await supabase.rpc(
      'accept_descent_quote',
      { request_uuid: id }
    );

    if (error) {
      return new Response('Devis indisponible.', {
        status: 400
      });
    }

    revalidatePath('/descente');

  } else {
    return new Response('Operation inconnue.', {
      status: 400
    });
  }

  revalidatePath('/paiements');

  return NextResponse.redirect(
    new URL('/paiements', appUrl),
    303
  );
}
