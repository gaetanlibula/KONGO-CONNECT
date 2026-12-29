import { NextResponse } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import { configuration, gateway, validUuid } from '@/lib/optgateway-test';


export async function POST(request:Request) {
  const user=await requireUser();
  const supabase=await createClient();

  const form=await request.formData();
  const id=String(form.get('order')||'');

  if (!validUuid(id)) {
    return NextResponse.json({error:'Ordre invalide'},{status:400});
  }

  const {data:order,error}=await supabase
    .from('payment_orders')
    .select('id,amount,currency,status,optgateway_test_confirmed_at')
    .eq('id',id)
    .eq('payer_id',user.id)
    .maybeSingle();

  if (error || !order || order.status!=='pending') {
    return NextResponse.json({error:'Ordre indisponible'},{status:404});
  }

  if (order.optgateway_test_confirmed_at) {
    return NextResponse.json({error:'Test déjà confirmé'},{status:409});
  }

  try {
    const {key,appUrl,db}=configuration();
    const reference=`KC-TEST-${order.id}`;

    const session=await gateway('/checkout/sessions',key,{
      amount:Number(order.amount).toFixed(2),
      currency:order.currency,
      reference,
      methods:['mobile_money','card'],
      description:'KONGO CONNECT — Test',
      return_url:new URL('/paiements',appUrl).href,
      cancel_url:new URL('/paiements',appUrl).href
    });

    if (!session.id?.startsWith('cs_test_') ||
        session.reference!==reference ||
        Number(session.amount)!==Number(order.amount) ||
        session.currency!==order.currency) {
      throw new Error('Session de test incohérente.');
    }

    const destination=new URL(session.url);

    if (destination.origin!=='https://pay.optgateway.com' ||
        !destination.pathname.startsWith('/pay/')) {
      throw new Error('Adresse de paiement invalide.');
    }

    const {data:registered,error:registrationError}=await db.rpc(
      'kc_record_test_session',{
        p_token:process.env.KONGO_PAYMENT_SERVER_TOKEN || '',
        order_uuid:id,
        session_id:session.id
      }
    );

    if (registrationError || !registered) {
      throw new Error('Session non enregistrée.');
    }

    return NextResponse.redirect(destination,303);

  } catch {
    return NextResponse.json({
      error:'Paiement de test indisponible. Vérifiez la configuration serveur.'
    },{status:503});
  }
}
