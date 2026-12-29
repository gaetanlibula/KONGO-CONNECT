import {claimMicrophone,releaseMicrophone} from '../lib/microphone-lock';
import {useEffect,useRef,useState} from 'react';
import {
  AppState,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';
import {
  mediaDevices,
  RTCPeerConnection,
  RTCSessionDescription,
  RTCView,
  MediaStream
} from 'react-native-webrtc';
import {supabase} from '../lib/supabase';

type Call={
  id:string;
  conversation_id:string;
  caller_id:string;
  callee_id:string;
  kind:'audio'|'video';
  status:'ringing'|'accepted'|'declined'|'ended';
  expires_at:string;
};

const fields=
  'id,conversation_id,caller_id,callee_id,kind,status,expires_at';

const sleep=(ms:number)=>
  new Promise<void>(resolve=>setTimeout(resolve,ms));

function Button({
  title,onPress,red=false,disabled=false
}:{
  title:string;
  onPress:()=>void;
  red?:boolean;
  disabled?:boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[
        s.button,
        red && {backgroundColor:'#b91c1c'},
        disabled && {opacity:0.5}
      ]}
    >
      <Text style={[
        s.buttonText,
        red && {color:'#ffffff'}
      ]}>
        {title}
      </Text>
    </Pressable>
  );
}

export default function NativeCalls({
  uid,conversationId
}:{
  uid:string;
  conversationId?:string;
}) {
  const [call,setCall]=useState<Call|null>(null);
  const [local,setLocal]=useState<MediaStream|null>(null);
  const [remote,setRemote]=useState<MediaStream|null>(null);
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [muted,setMuted]=useState(false);
  const [cameraOff,setCameraOff]=useState(false);

  const current=useRef<Call|null>(null);
  const pc=useRef<RTCPeerConnection|null>(null);
  const stream=useRef<MediaStream|null>(null);
  const remoteStream=useRef<MediaStream|null>(null);

  const alive=useRef(true);
  const working=useRef(false);
  const polling=useRef(false);
  const generation=useRef(0);
  const started=useRef(0);
  const signalSent=useRef(false);
  const answerApplied=useRef(false);

  function show(value:Call|null) {
    current.current=value;
    if(alive.current) setCall(value);
  }

  function release() {
    generation.current++;
    releaseMicrophone('call');

    if(pc.current) {
      try {pc.current.close();} catch {}
      pc.current=null;
    }

    stream.current?.getTracks().forEach(t=>t.stop());
    remoteStream.current?.getTracks().forEach(t=>t.stop());

    stream.current=null;
    remoteStream.current=null;
    signalSent.current=false;
    answerApplied.current=false;
    started.current=0;

    if(alive.current) {
      setLocal(null);
      setRemote(null);
      setMuted(false);
      setCameraOff(false);
    }
  }

  async function finish(
    message='Appel terminé',
    decision='end'
  ) {
    const id=current.current?.id;

    release();
    show(null);

    if(alive.current) setStatus(message);

    if(id) {
      try {
        await supabase.rpc('respond_kongo_call',{
          call_uuid:id,
          decision
        });
      } catch {}
    }
  }

  async function verify() {
    const {data,error}=await supabase.auth.getUser();

    if(
      error ||
      data.user?.id!==uid ||
      !data.user.email_confirmed_at
    ) throw new Error('Compte indisponible');
  }

  async function permissions(video:boolean) {
    if(Platform.OS!=='android') return;

    const required: Parameters<typeof PermissionsAndroid.requestMultiple>[0]=[
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
    ];

    if(video) {
      required.push(PermissionsAndroid.PERMISSIONS.CAMERA);
    }

    const result=
      await PermissionsAndroid.requestMultiple(required);

    if(required.some(p=>
      result[p]!==PermissionsAndroid.RESULTS.GRANTED
    )) {
      throw new Error('Permissions refusées');
    }
  }

  async function createPeer(c:Call,version:number) {
    if(!claimMicrophone('call')) throw new Error('Microphone occupe');
    await permissions(c.kind==='video');

    if(generation.current!==version) throw new Error();

    const media=await mediaDevices.getUserMedia({
      audio:true,
      video:c.kind==='video'
        ?{facingMode:'user',width:640,height:480,frameRate:24}
        :false
    });

    if(generation.current!==version || !alive.current) {
      media.getTracks().forEach(t=>t.stop());
      throw new Error();
    }

    stream.current=media;
    setLocal(media);

    const connection=new RTCPeerConnection({
      iceServers:[
        {urls:'stun:stun.l.google.com:19302'}
      ]
    });

    pc.current=connection;

    media.getTracks().forEach(track=>{
      connection.addTrack(track,media);
    });

    const events=connection as unknown as {
      addEventListener(
        type:'track',
        listener:(event:{
          streams:MediaStream[];
          track:ReturnType<MediaStream['getTracks']>[number];
        })=>void
      ):void;

      addEventListener(
        type:'connectionstatechange',
        listener:()=>void
      ):void;
    };

    if(typeof events.addEventListener!=='function') {
      throw new Error('WebRTC indisponible');
    }

    events.addEventListener('track',event=>{
      if(generation.current!==version) return;

      const incoming=event.streams[0];

      if(incoming) {
        remoteStream.current=incoming;
        setRemote(incoming);
      } else {
        if(!remoteStream.current) {
          remoteStream.current=new MediaStream();
        }

        remoteStream.current.addTrack(event.track);

        setRemote(remoteStream.current);
      }
    });

    events.addEventListener('connectionstatechange',()=>{
      if(generation.current!==version) return;

      if(connection.connectionState==='connected') {
        setStatus('Appel connecté');
      }

      if(connection.connectionState==='failed') {
        void finish('Connexion audio ou vidéo interrompue');
      }
    });

    return connection;
  }

  async function gather(
    connection:RTCPeerConnection,
    version:number
  ) {
    for(let i=0;i<80;i++) {
      if(generation.current!==version) throw new Error();

      if(connection.iceGatheringState==='complete') {
        const sdp=connection.localDescription?.sdp;

        if(!sdp) throw new Error();

        return sdp;
      }

      await sleep(250);
    }

    throw new Error('Connexion réseau indisponible');
  }

  async function sendSignal(
    c:Call,
    kind:'offer'|'answer',
    sdp:string,
    version:number
  ) {
    if(
      generation.current!==version ||
      current.current?.id!==c.id
    ) throw new Error();

    const {error}=await supabase.from('kongo_call_signals')
      .insert({
        call_id:c.id,
        sender_id:uid,
        kind,
        sdp
      });

    if(error) throw error;

    signalSent.current=true;
  }

  async function begin(kind:'audio'|'video') {
    if(!conversationId || working.current || current.current) return;

    working.current=true;
    setBusy(true);

    try {
      await verify();

      const {data:conversation,error:conversationError}=
        await supabase.from('conversations')
          .select('id,is_group')
          .eq('id',conversationId)
          .maybeSingle();

      if(
        conversationError ||
        !conversation ||
        conversation.is_group
      ) {
        setStatus('Les appels sont réservés aux conversations privées.');
        return;
      }

      const {data:id,error}=await supabase.rpc(
        'start_kongo_call',{
          conversation_uuid:conversationId,
          media_kind:kind
        }
      );

      if(error || !id) throw new Error();

      const {data:created,error:readError}=
        await supabase.from('kongo_calls')
          .select(fields)
          .eq('id',id)
          .single();

      if(readError || !created || !alive.current) {
        await supabase.rpc('respond_kongo_call',{
          call_uuid:id,
          decision:'end'
        });
        throw new Error();
      }

      show(created as Call);
      setStatus('Invitation envoyée. En attente de réponse.');

    } catch {
      if(alive.current) setStatus('Impossible de lancer cet appel.');
    } finally {
      working.current=false;
      if(alive.current) setBusy(false);
    }
  }

  async function accept() {
    const incoming=current.current;

    if(
      !incoming ||
      incoming.callee_id!==uid ||
      incoming.status!=='ringing' ||
      working.current
    ) return;

    working.current=true;
    setBusy(true);

    try {
      await verify();
      await permissions(incoming.kind==='video');

      const {data,error}=await supabase.rpc(
        'respond_kongo_call',{
          call_uuid:incoming.id,
          decision:'accept'
        }
      );

      if(error || !data) throw new Error();

      setStatus('Connexion en cours...');

    } catch {
      await finish('Impossible d’accepter cet appel');
    } finally {
      working.current=false;
      if(alive.current) setBusy(false);
    }
  }

  async function tick() {
    if(
      polling.current ||
      working.current ||
      !alive.current ||
      AppState.currentState==='background'
    ) return;

    polling.current=true;

    const version=generation.current;

    try {
      const active=current.current;

      if(!active) {
        const {data,error}=await supabase.from('kongo_calls')
          .select(fields)
          .eq('callee_id',uid)
          .eq('status','ringing')
          .gt('expires_at',new Date().toISOString())
          .order('created_at',{ascending:false})
          .limit(1)
          .maybeSingle();

        if(
          !error && data &&
          alive.current &&
          generation.current===version &&
          !working.current &&
          !current.current
        ) {
          show(data as Call);
          setStatus('Appel entrant');
        }

        return;
      }

      const {data,error}=await supabase.from('kongo_calls')
        .select(fields)
        .eq('id',active.id)
        .maybeSingle();

      if(
        generation.current!==version ||
        current.current?.id!==active.id
      ) return;

      if(
        error ||
        !data ||
        data.status==='ended' ||
        data.status==='declined' ||
        Date.parse(data.expires_at)<=Date.now()
      ) {
        await finish('Appel terminé ou indisponible');
        return;
      }

      const c=data as Call;
      show(c);

      if(c.status!=='accepted') return;

      if(!started.current) started.current=Date.now();

      if(
        Date.now()-started.current>60000 &&
        pc.current?.connectionState!=='connected' &&
        !['connected','completed'].includes(
          pc.current?.iceConnectionState || ''
        )
      ) {
        await finish('Le réseau n’a pas permis la connexion.');
        return;
      }

      const {data:signals,error:signalError}=
        await supabase.from('kongo_call_signals')
          .select('kind,sdp,sender_id')
          .eq('call_id',c.id)
          .order('created_at');

      if(signalError) throw signalError;

      if(generation.current!==version) return;

      if(c.caller_id===uid) {
        if(!signalSent.current) {
          setStatus('Connexion en cours...');

          const connection=
            pc.current || await createPeer(c,version);

          const offer=await connection.createOffer();

          await connection.setLocalDescription(offer);

          const sdp=await gather(connection,version);

          await sendSignal(c,'offer',sdp,version);
        }

        const answer=signals?.find(x=>
          x.kind==='answer' && x.sender_id===c.callee_id
        );

        if(answer && !answerApplied.current && pc.current) {
          await pc.current.setRemoteDescription(
            new RTCSessionDescription({
              type:'answer',
              sdp:answer.sdp
            })
          );

          answerApplied.current=true;
        }

      } else {
        const offer=signals?.find(x=>
          x.kind==='offer' && x.sender_id===c.caller_id
        );

        if(offer && !signalSent.current) {
          setStatus('Connexion en cours...');

          const connection=
            pc.current || await createPeer(c,version);

          await connection.setRemoteDescription(
            new RTCSessionDescription({
              type:'offer',
              sdp:offer.sdp
            })
          );

          const answer=await connection.createAnswer();

          await connection.setLocalDescription(answer);

          const sdp=await gather(connection,version);

          await sendSignal(c,'answer',sdp,version);
        }
      }

    } catch {
      if(
        generation.current===version &&
        current.current &&
        alive.current
      ) {
        await finish('Appel indisponible sur ce réseau');
      }
    } finally {
      polling.current=false;
    }
  }

  useEffect(()=>{
    alive.current=true;

    const timer=setInterval(()=>void tick(),1800);

    const listener=AppState.addEventListener('change',state=>{
      if(state==='background' && current.current) {
        void finish('Appel arrêté en arrière-plan');
      }
    });

    void tick();

    return ()=>{
      alive.current=false;
      clearInterval(timer);
      listener.remove();

      const id=current.current?.id;
      release();
      current.current=null;

      if(id) {
        void supabase.rpc('respond_kongo_call',{
          call_uuid:id,
          decision:'end'
        });
      }
    };
  },[uid]);

  function toggleMicrophone() {
    const next=!muted;

    stream.current?.getAudioTracks().forEach(t=>{
      t.enabled=!next;
    });

    setMuted(next);
  }

  function toggleCamera() {
    const next=!cameraOff;

    stream.current?.getVideoTracks().forEach(t=>{
      t.enabled=!next;
    });

    setCameraOff(next);
  }

  if(!conversationId && !call && !status) return null;

  return (
    <View style={s.card}>
      <Text style={s.heading}>KONGO APPELS</Text>

      {!!status && <Text style={s.text}>{status}</Text>}

      {!call && conversationId && (
        <>
          <Button
            title="Appel audio"
            disabled={busy}
            onPress={()=>void begin('audio')}
          />

          <Button
            title="Appel vidéo"
            disabled={busy}
            onPress={()=>void begin('video')}
          />
        </>
      )}

      {call?.status==='ringing' && call.callee_id===uid && (
        <>
          <Text style={s.text}>
            Appel {call.kind==='video'?'vidéo':'audio'} entrant
          </Text>

          <Button
            title="Accepter"
            disabled={busy}
            onPress={()=>void accept()}
          />

          <Button
            title="Refuser"
            red
            disabled={busy}
            onPress={()=>void finish('Appel refusé','decline')}
          />
        </>
      )}

      {call?.status==='accepted' && (
        <>
          {call.kind==='video' && remote && (
            <RTCView
              streamURL={remote.toURL()}
              style={s.video}
              objectFit="contain"
            />
          )}

          {call.kind==='video' && local && !cameraOff && (
            <RTCView
              streamURL={local.toURL()}
              style={s.preview}
              mirror
              objectFit="cover"
            />
          )}

          <Button
            title={muted?'Activer le micro':'Couper le micro'}
            disabled={!local}
            onPress={toggleMicrophone}
          />

          {call.kind==='video' && (
            <Button
              title={cameraOff?'Activer la caméra':'Couper la caméra'}
              disabled={!local}
              onPress={toggleCamera}
            />
          )}
        </>
      )}

      {call && (
        <Button
          title="Raccrocher"
          red
          disabled={busy}
          onPress={()=>void finish()}
        />
      )}
    </View>
  );
}

const s=StyleSheet.create({
  card:{
    backgroundColor:'#10243c',
    borderRadius:16,
    padding:15,
    gap:12
  },
  heading:{
    color:'#e5bb64',
    fontSize:18,
    fontWeight:'800'
  },
  text:{color:'#ffffff',fontSize:15},
  video:{
    width:'100%',
    height:280,
    backgroundColor:'#000000'
  },
  preview:{
    width:120,
    height:160,
    backgroundColor:'#000000'
  },
  button:{
    backgroundColor:'#e5bb64',
    padding:13,
    borderRadius:12,
    alignItems:'center'
  },
  buttonText:{color:'#071426',fontWeight:'800'}
});
