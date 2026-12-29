import {useEffect,useRef,useState} from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';
import {
  useAudioRecorder,
  useAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync
} from 'expo-audio';
import * as Crypto from 'expo-crypto';
import {File} from 'expo-file-system';
import {supabase} from '../lib/supabase';
import {
  claimMicrophone,
  releaseMicrophone,
  microphoneBusy
} from '../lib/microphone-lock';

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

type Draft={uri:string;seconds:number};

export function VoiceComposer({
  uid,conversationId,onSent
}:{
  uid:string;
  conversationId:string;
  onSent:()=>void;
}) {
  const recorder=useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [recording,setRecording]=useState(false);
  const [busy,setBusy]=useState(false);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [message,setMessage]=useState('');

  const held=useRef(false);
  const active=useRef(false);
  const alive=useRef(true);
  const locked=useRef(false);
  const saved=useRef<Draft|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);

  function deleteDraft() {
    if(saved.current) {
      try {
        new File(saved.current.uri).delete();
      } catch {}
    }

    saved.current=null;

    if(alive.current) setDraft(null);
  }

  async function release() {
    if(!held.current) return;

    try {
      await setAudioModeAsync({allowsRecording:false});
    } finally {
      held.current=false;
      releaseMicrophone('voice');
    }
  }

  async function stop() {
    if(!active.current) return;

    active.current=false;

    if(timer.current) clearTimeout(timer.current);

    try {
      const seconds=Math.max(
        1,
        Math.min(
          120,
          Math.ceil(recorder.getStatus().durationMillis/1000)
        )
      );

      await recorder.stop();

      const uri=recorder.uri;

      if(uri && alive.current) {
        const value={uri,seconds};
        saved.current=value;
        setDraft(value);
      } else if(uri) {
        try {new File(uri).delete();} catch {}
      }

    } catch {
      if(alive.current) {
        setMessage('Enregistrement indisponible.');
      }
    } finally {
      await release().catch(()=>{});
      if(alive.current) setRecording(false);
    }
  }

  async function record() {
    if(locked.current || active.current || saved.current) return;

    locked.current=true;
    setBusy(true);
    setMessage('');

    try {
      const permission=await requestRecordingPermissionsAsync();

      if(!permission.granted || !alive.current) {
        throw new Error();
      }

      if(!claimMicrophone('voice')) {
        setMessage('Le microphone est déjà utilisé par un appel.');
        return;
      }

      held.current=true;

      await setAudioModeAsync({
        allowsRecording:true,
        playsInSilentMode:true
      });

      await recorder.prepareToRecordAsync();

      if(!alive.current || AppState.currentState==='background') {
        await release();
        return;
      }

      recorder.record({forDuration:120});

      active.current=true;
      setRecording(true);

      timer.current=setTimeout(()=>void stop(),115000);

    } catch {
      await release().catch(()=>{});
      if(alive.current) setMessage('Microphone indisponible.');
    } finally {
      locked.current=false;
      if(alive.current) setBusy(false);
    }
  }

  async function send() {
    const value=saved.current;

    if(!value || locked.current || active.current) return;

    locked.current=true;
    setBusy(true);
    setMessage('');

    let path:string|null=null;
    let uploaded=false;
    let inserted=false;

    try {
      const {data,error}=await supabase.auth.getUser();

      if(
        error ||
        data.user?.id!==uid ||
        !data.user.email_confirmed_at
      ) throw new Error();

      const file=new File(value.uri);

      if(file.size<=0 || file.size>10*1024*1024) {
        throw new Error();
      }

      const buffer=await file.arrayBuffer();

      if(buffer.byteLength>10*1024*1024) throw new Error();

      const id=Crypto.randomUUID();

      path=`${uid}/${conversationId}/${id}.m4a`;

      const result=await supabase.storage
        .from('kc-message-voice')
        .upload(path,buffer,{
          contentType:'audio/mp4',
          upsert:false,
          cacheControl:'60'
        });

      if(result.error) throw result.error;

      uploaded=true;

      const messageResult=await supabase.from('messages').insert({
        id,
        conversation_id:conversationId,
        sender_id:uid,
        body:'[Message vocal]',
        voice_path:path,
        voice_seconds:value.seconds
      });

      if(messageResult.error) throw messageResult.error;

      inserted=true;
      deleteDraft();

      if(alive.current) {
        setMessage('Message vocal envoyé.');
        onSent();
      }

    } catch {
      if(uploaded && !inserted && path) {
        try {
          await supabase.storage
            .from('kc-message-voice')
            .remove([path]);
        } catch {}
      }

      if(alive.current) {
        setMessage('Envoi non confirmé. Actualisez avant de réessayer.');
      }
    } finally {
      locked.current=false;
      if(alive.current) setBusy(false);
    }
  }

  useEffect(()=>{
    alive.current=true;

    const listener=AppState.addEventListener('change',state=>{
      if(state==='background') void stop();
    });

    return ()=>{
      alive.current=false;
      listener.remove();
      deleteDraft();
      void stop();
    };
  },[]);

  return (
    <View style={s.card}>
      <Text style={s.title}>Message vocal</Text>

      {!recording && !draft && (
        <Button
          label="Enregistrer un vocal"
          onPress={record}
          disabled={busy}
        />
      )}

      {recording && (
        <>
          <Text style={s.text}>Enregistrement en cours...</Text>
          <Button
            label="Arrêter l’enregistrement"
            onPress={()=>void stop()}
          />
        </>
      )}

      {draft && (
        <>
          <Text style={s.text}>
            Enregistrement prêt — {draft.seconds} s
          </Text>
          <Button
            label="Envoyer le vocal"
            disabled={busy}
            onPress={send}
          />
          <Button
            label="Supprimer le brouillon"
            disabled={busy}
            onPress={deleteDraft}
          />
        </>
      )}

      {!!message && <Text style={s.text}>{message}</Text>}
    </View>
  );
}

function Playback({url}:{url:string}) {
  const player=useAudioPlayer(url);
  const [notice,setNotice]=useState('');

  return (
    <View style={s.card}>
      <Button
        label="Écouter"
        onPress={()=>{
          if(microphoneBusy()) {
            setNotice('Terminez la communication audio en cours.');
            return;
          }

          setNotice('');
          player.play();
        }}
      />

      <Button
        label="Pause"
        onPress={()=>player.pause()}
      />

      {!!notice && <Text style={s.text}>{notice}</Text>}
    </View>
  );
}

export function VoicePlayer({
  messageId,path,seconds
}:{
  messageId:string;
  path:string;
  seconds:number;
}) {
  const [url,setUrl]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);

  async function open() {
    setBusy(true);
    setError('');

    try {
      const {data:message,error:messageError}=
        await supabase.from('messages')
          .select('id')
          .eq('id',messageId)
          .eq('voice_path',path)
          .maybeSingle();

      if(messageError || !message) throw new Error();

      const {data,error:storageError}=
        await supabase.storage
          .from('kc-message-voice')
          .createSignedUrl(path,120);

      if(storageError || !data?.signedUrl) throw new Error();

      setUrl(data.signedUrl);

    } catch {
      setError('Message vocal indisponible.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(()=>{
    if(!url) return;

    const timer=setTimeout(()=>setUrl(''),120000);

    return ()=>clearTimeout(timer);
  },[url]);

  return (
    <View style={s.card}>
      <Text style={s.text}>Message vocal — {seconds} s</Text>

      {url?(
        <>
          <Playback url={url}/>
          <Button label="Fermer" onPress={()=>setUrl('')}/>
        </>
      ):(
        <Button
          label="Charger le vocal"
          disabled={busy}
          onPress={open}
        />
      )}

      {!!error && <Text style={s.text}>{error}</Text>}
    </View>
  );
}

const s=StyleSheet.create({
  card:{
    backgroundColor:'#10243c',
    padding:13,
    borderRadius:12,
    gap:10
  },
  title:{color:'#e5bb64',fontWeight:'800',fontSize:16},
  text:{color:'#ffffff'},
  button:{
    backgroundColor:'#e5bb64',
    padding:13,
    borderRadius:10,
    alignItems:'center'
  },
  buttonText:{color:'#071426',fontWeight:'800'}
});
