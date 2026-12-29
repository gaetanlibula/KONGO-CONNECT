import { createClient } from '@supabase/supabase-js';

export function configuration() {
  if (!/^[a-f0-9]{64}$/.test(
    process.env.KONGO_PAYMENT_SERVER_TOKEN || ''
  )) {
    throw new Error('Configuration paiement indisponible.');
  }

  const key=process.env.OPTGATEWAY_API_KEY;
  const secret=process.env.OPTGATEWAY_WEBHOOK_SECRET;
  const base=(process.env.KONGO_PUBLIC_APP_URL || process.env.RENDER_EXTERNAL_URL);
  const service=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (!key?.startsWith('sk_test_') ||
      !secret || !base || !service || !url) {
    throw new Error('Configuration sandbox incomplète.');
  }

  const appUrl=new URL(base);

  if (appUrl.protocol!=='https:') {
    throw new Error('Adresse HTTPS requise.');
  }

  return {
    key,secret,appUrl,
    db:createClient(url,service,{
      auth:{persistSession:false,autoRefreshToken:false}
    })
  };
}

export type CheckoutSession = {
  id:string;
  url:string;
  status:string;
  reference:string;
  amount:string;
  currency:string;
};

export async function gateway(
  path:string,
  key:string,
  body?:object
):Promise<CheckoutSession> {
  const res=await fetch(`https://pay.optgateway.com/v1${path}`,{
    method:body?'POST':'GET',
    headers:{
      Authorization:`Bearer ${key}`,
      'Content-Type':'application/json'
    },
    body:body?JSON.stringify(body):undefined,
    cache:'no-store',
    signal:AbortSignal.timeout(10000)
  });

  if (!res.ok) throw new Error('OPTGateway indisponible.');

  return await res.json();
}

export function validUuid(id:string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}
