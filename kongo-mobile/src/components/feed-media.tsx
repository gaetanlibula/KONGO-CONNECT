import { useEffect,useRef,useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { VideoView,useVideoPlayer } from 'expo-video';
import { supabase } from '../lib/supabase';

const LIMIT=30*1024*1024;

const imageTypes=[
  'image/jpeg',
  'image/png',
  'image/webp'
];

const videoTypes=[
  'video/mp4',
  'video/webm'
];

function Button({
  label,onPress,disabled=false
}:{
  label:string;
  onPress:()=>void;
  disabled?:boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[s.button,disabled && {opacity:0.5}]}
    >
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}

export function FeedMediaComposer({
  uid,onPosted
}:{
  uid:string;
  onPosted:()=>void;
}) {
  const [asset,setAsset]=useState<ImagePicker.ImagePickerAsset|null>(null);
  const [caption,setCaption]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const lock=useRef(false);

  async function choose() {
    if(lock.current) return;

    lock.current=true;
    setBusy(true);
    setMessage('');

    try {
      const result=await ImagePicker.launchImageLibraryAsync({
        mediaTypes:['images','videos'],
        allowsMultipleSelection:false,
        quality:0.8
      });

      if(result.canceled) return;

      const selected=result.assets[0];
      const file=new File(selected.uri);
      const mime=selected.mimeType || file.type;

      if(
        !imageTypes.includes(mime) &&
        !videoTypes.includes(mime)
      ) {
        setMessage('Format accepté : JPEG, PNG, WebP, MP4 ou WebM.');
        return;
      }

      if(file.size<=0 || file.size>LIMIT) {
        setMessage('Le média doit faire moins de 30 Mio.');
        return;
      }

      setAsset(selected);

    } catch {
      setMessage('Impossible de sélectionner ce média.');
    } finally {
      lock.current=false;
      setBusy(false);
    }
  }

  async function publish() {
    if(!asset || lock.current) return;

    lock.current=true;
    setBusy(true);
    setMessage('');

    let path:string|null=null;
    let uploaded=false;
    let registered=false;

    try {
      const {data,error:authError}=
        await supabase.auth.getUser();

      if(
        authError ||
        data.user?.id!==uid ||
        !data.user.email_confirmed_at
      ) throw new Error('Compte indisponible');

      const file=new File(asset.uri);
      const mime=asset.mimeType || file.type;

      if(
        !imageTypes.includes(mime) &&
        !videoTypes.includes(mime)
      ) throw new Error('Format non autorisé');

      if(file.size<=0 || file.size>LIMIT) {
        throw new Error('Taille non autorisée');
      }

      const binary=await file.arrayBuffer();

      if(binary.byteLength<=0 || binary.byteLength>LIMIT) {
        throw new Error('Fichier non autorisé');
      }

      const id=Crypto.randomUUID();

      path=`${uid}/${id}/media`;

      const {error:uploadError}=
        await supabase.storage
          .from('kc-feed-media')
          .upload(path,binary,{
            contentType:mime,
            upsert:false,
            cacheControl:'60'
          });

      if(uploadError) throw uploadError;

      uploaded=true;

      const {error:postError}=
        await supabase.from('feed_posts').insert({
          id,
          author_id:uid,
          category:'publication',
          body:caption.trim(),
          media_path:path,
          media_kind:imageTypes.includes(mime)?'image':'video'
        });

      if(postError) throw postError;

      registered=true;

      setAsset(null);
      setCaption('');
      setMessage('Média publié avec succès.');
      onPosted();

    } catch {
      if(uploaded && !registered && path) {
        try {
          await supabase.storage
            .from('kc-feed-media')
            .remove([path]);
        } catch {
          // Le stockage privé conserve ses règles d'accès.
        }
      }

      setMessage(
        'Publication non confirmée. Actualisez le fil avant de réessayer.'
      );

    } finally {
      lock.current=false;
      setBusy(false);
    }
  }

  return (
    <View style={s.card}>
      <Text style={s.heading}>Photo ou vidéo</Text>

      <Button
        label="Sélectionner un média"
        onPress={choose}
        disabled={busy}
      />

      {asset && (
        <>
          {asset.type==='image' && (
            <Image
              source={{uri:asset.uri}}
              style={s.media}
              resizeMode="contain"
            />
          )}

          <Text style={s.text}>
            {asset.fileName || 'Média sélectionné'}
          </Text>

          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder="Description facultative..."
            placeholderTextColor="#94a3b8"
            multiline
            maxLength={10000}
            style={s.input}
          />

          <Button
            label={busy?'Publication en cours...':'Publier le média'}
            onPress={publish}
            disabled={busy}
          />

          <Button
            label="Annuler la sélection"
            onPress={()=>setAsset(null)}
            disabled={busy}
          />
        </>
      )}

      {!!message && <Text style={s.text}>{message}</Text>}
    </View>
  );
}

function Video({url}:{url:string}) {
  const player=useVideoPlayer(url);

  return (
    <VideoView
      player={player}
      nativeControls
      contentFit="contain"
      style={s.media}
    />
  );
}

export function FeedMediaViewer({
  postId,path,kind
}:{
  postId:string;
  path:string;
  kind:string;
}) {
  const [url,setUrl]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');

  useEffect(()=>{
    if(!url) return;

    const timer=setTimeout(()=>setUrl(''),110000);

    return ()=>clearTimeout(timer);
  },[url]);

  async function open() {
    setBusy(true);
    setError('');

    try {
      const {data:post,error:postError}=
        await supabase.from('feed_posts')
          .select('id')
          .eq('id',postId)
          .eq('media_path',path)
          .eq('hidden',false)
          .maybeSingle();

      if(postError || !post) throw new Error();

      const {data,error:mediaError}=
        await supabase.storage
          .from('kc-feed-media')
          .createSignedUrl(path,120);

      if(mediaError || !data?.signedUrl) throw new Error();

      setUrl(data.signedUrl);

    } catch {
      setError('Média indisponible ou accès refusé.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={s.card}>
      {url ? (
        <>
          {kind==='video'?(
            <Video url={url}/>
          ):(
            <Image
              source={{uri:url}}
              style={s.media}
              resizeMode="contain"
            />
          )}

          <Button
            label="Fermer le média"
            onPress={()=>setUrl('')}
          />
        </>
      ):(
        <Button
          label={kind==='video'?'Lire la vidéo':'Afficher la photo'}
          onPress={open}
          disabled={busy}
        />
      )}

      {!!error && <Text style={s.text}>{error}</Text>}
    </View>
  );
}

const s=StyleSheet.create({
  card:{
    backgroundColor:'#10243c',
    padding:12,
    borderRadius:14,
    gap:12
  },
  heading:{color:'#e5bb64',fontWeight:'800',fontSize:17},
  text:{color:'#e2e8f0'},
  media:{
    width:'100%',
    height:220,
    borderRadius:12,
    backgroundColor:'#071426'
  },
  input:{
    backgroundColor:'#071426',
    color:'#ffffff',
    padding:14,
    borderRadius:12
  },
  button:{
    backgroundColor:'#e5bb64',
    padding:13,
    borderRadius:10,
    alignItems:'center'
  },
  buttonText:{color:'#071426',fontWeight:'800'}
});
