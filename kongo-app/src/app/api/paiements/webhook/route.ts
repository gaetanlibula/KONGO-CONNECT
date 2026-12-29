import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { configuration, gateway, validUuid } from '@/lib/optgateway-test';


export async function POST(request:Request) {
  try {
    const {key,secret,db}=configuration();

    const raw=Buffer.from(await request.arrayBuffer());

    if (raw.length>100000) {
      return new Response(null,{status:413});
    }

    const header=request.headers.get('OPTGateway-Signature')||'';

    const parts=Object.fromEntries(
      header.split(',').map(p=>p.trim().split('='))
    );

    const timestamp=parts.t || '';
    const signature=parts.v1 || '';

    if (!/^\d+$/.test(timestamp) ||
        !/^[a-f0-9]{64}$/i.test(signature) ||
        Math.abs(Date.now()/1000-Number(timestamp))>300) {
      return new Response(null,{status:400});
    }

    const expected=createHmac('sha256',secret)
      .update(`${timestamp}.`)
      .update(raw).digest();

    if (!timingSafeEqual(expected,Buffer.from(signature,'hex'))) {
      return new Response(null,{status:400});
    }

    const event=JSON.parse(raw.toString('utf8'));

    if (event.type!=='checkout.session.completed') {
      return NextResponse.json({received:true});
    }

    const sessionId=String(event.data?.id||'');
    const reference=String(event.data?.reference||'');
    const eventId=String(event.id||'');

    if (!sessionId.startsWith('cs_test_') ||
        !reference.startsWith('KC-TEST-') ||
        !eventId) {
      return new Response(null,{status:400});
    }

    const id=reference.slice('KC-TEST-'.length);

    if (!validUuid(id)) return new Response(null,{status:400});

    const session=await gateway(
      `/checkout/sessions/${encodeURIComponent(sessionId)}`,key
    );

    if (session.id!==sessionId ||
        session.status!=='completed' ||
        session.reference!==reference) {
      return new Response(null,{status:409});
    }

    const {data,error}=await db.rpc(
      'kc_record_test_confirmation',{
        p_token:process.env.KONGO_PAYMENT_SERVER_TOKEN || '',
        order_uuid:id,
        session_id:sessionId,
        event_id:eventId,
        verified_amount:Number(session.amount),
        verified_currency:session.currency
      }
    );

    if (error || !data) {
      return new Response(null,{status:409});
    }

    return NextResponse.json({
      received:true,
      mode:'test'
    });

  } catch {
    return new Response(null,{status:503});
  }
}
