import {fetch} from 'expo/fetch';
import {File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import * as Sharing from 'expo-sharing';
import {supabase} from './supabase';

export async function downloadVault(uid:string,id:string) {
  const {data:auth,error:authError}=
    await supabase.auth.getUser();

  if(authError || auth.user?.id!==uid) throw new Error();

  const {data:document,error:documentError}=
    await supabase.from('project_deposits')
      .select('filename,sha256,file_size,mime_type')
      .eq('id',id)
      .maybeSingle();

  if(documentError || !document) throw new Error();

  const extensions:Record<string,string>={
    'application/pdf':'pdf',
    'image/jpeg':'jpg',
    'image/png':'png',
    'image/webp':'webp'
  };

  const ext=extensions[document.mime_type];
  const expected=Number(document.file_size);

  if(!ext || expected<=0 || expected>20*1024*1024) {
    throw new Error();
  }

  const {data:sessionData,error:sessionError}=
    await supabase.auth.getSession();

  if(
    sessionError ||
    sessionData.session?.user.id!==uid
  ) throw new Error();

  const {data:path,error:accessError}=
    await supabase.rpc('kc_vault_prepare_download',{
      p_deposit:id
    });

  if(accessError || typeof path!=='string' || !path) {
    throw new Error();
  }

  const parts=path.split('/');

  if(parts.some(p=>!p || p==='.' || p==='..')) {
    throw new Error();
  }

  const base=process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key=process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if(!base || !key) throw new Error();

  const endpoint=
    base.replace(/\/$/,'')+
    '/storage/v1/object/authenticated/kc-project-vault/'+
    parts.map(encodeURIComponent).join('/');

  const response=await fetch(endpoint,{
    redirect:'error',
    headers:{
      Authorization:
        `Bearer ${sessionData.session.access_token}`,
      apikey:key
    }
  });

  if(!response.ok) throw new Error();

  const bytes=new Uint8Array(await response.arrayBuffer());

  if(bytes.byteLength!==expected) throw new Error();

  const digest=await Crypto.digest(
    Crypto.CryptoDigestAlgorithm.SHA256,
    bytes
  );

  const hash=Array.from(new Uint8Array(digest))
    .map(value=>value.toString(16).padStart(2,'0'))
    .join('');

  if(hash.toLowerCase()!==document.sha256.toLowerCase()) {
    throw new Error('Intégrité du document non confirmée');
  }

  if(!await Sharing.isAvailableAsync()) throw new Error();

  const copy=new File(
    Paths.cache,
    `kongo-${Crypto.randomUUID()}.${ext}`
  );

  try {
    copy.create();
    copy.write(bytes);

    await Sharing.shareAsync(copy.uri,{
      mimeType:document.mime_type,
      dialogTitle:document.filename
    });

  } finally {
    try {if(copy.exists) copy.delete();} catch {}
  }

  return {error:null};
}
