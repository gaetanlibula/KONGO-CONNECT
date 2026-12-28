'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { createClient } from '@/lib/supabase';
import { Phone, Video, PhoneOff, Mic } from 'lucide-react';

type Call = {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  kind: 'audio' | 'video';
  status: 'ringing' | 'accepted';
};

function gatherIce(peer: RTCPeerConnection) {
  return new Promise<void>(resolve => {
    if (peer.iceGatheringState === 'complete') {
      resolve();
      return;
    }

    function finish() {
      clearTimeout(timer);
      peer.removeEventListener('icegatheringstatechange', changed);
      resolve();
    }

    function changed() {
      if (peer.iceGatheringState === 'complete') finish();
    }

    const timer = setTimeout(finish, 8000);
    peer.addEventListener('icegatheringstatechange', changed);
  });
}

export default function CallControls({
  userId,
  conversationId,
  isGroup
}: {
  userId: string;
  conversationId: string;
  isGroup: boolean;
}) {
  const [supabase] = useState(() => createClient());
  const [call, setCall] = useState<Call | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  const current = useRef<Call | null>(null);
  const lock = useRef(false);
  const mounted = useRef(true);
  const media = useRef<MediaStream | null>(null);
  const remote = useRef<MediaStream | null>(null);
  const peer = useRef<RTCPeerConnection | null>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);

  const selectCall = useCallback((value: Call | null) => {
    current.current = value;
    setCall(value);
  }, []);

  const stopMedia = useCallback(() => {
    peer.current?.close();
    peer.current = null;

    media.current?.getTracks().forEach(track => track.stop());
    media.current = null;
    remote.current = null;

    if (localVideo.current) localVideo.current.srcObject = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;

    setMuted(false);
    setCameraOff(false);
  }, []);

  useEffect(() => {
    let alive = true;
    let polling = false;

    async function refresh() {
      if (polling || lock.current) return;
      polling = true;

      try {
        const {data,error} = await supabase
          .from('kongo_calls')
          .select('id,conversation_id,caller_id,callee_id,kind,status')
          .in('status',['ringing','accepted'])
          .gt('expires_at',new Date().toISOString())
          .order('created_at',{ascending:false});

        if (!alive || error) return;

        const calls: Call[] = data || [];

        if (current.current) {
          const found = calls.find(c => c.id === current.current?.id);
          if (found) {
            if (found.status !== current.current.status) {
              selectCall(found);
            }
          } else {
            stopMedia();
            selectCall(null);
            setMessage('Appel terminé ou invitation expirée.');
          }
        } else {
          const incoming = calls.find(c =>
            c.callee_id===userId && c.status==='ringing'
          );
          if (incoming) {
            selectCall(incoming);
            setMessage('Appel entrant');
          }
        }
      } finally {
        polling = false;
      }
    }

    void refresh();
    const timer = setInterval(refresh,1500);

    return () => {
      alive = false;
      clearInterval(timer);
    };
  },[supabase,userId,selectCall,stopMedia]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      peer.current?.close();
      media.current?.getTracks().forEach(t=>t.stop());
    };
  },[]);

  async function activateMedia(kind: 'audio' | 'video') {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone ou caméra indisponible.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio:true,
      video:kind==='video'
    });
    if (!mounted.current) {
      stream.getTracks().forEach(t=>t.stop());
      throw new Error('Appel interrompu.');
    }
    media.current = stream;

    if (localVideo.current) {
      localVideo.current.srcObject = media.current;
    }
  }

  async function start(kind: 'audio' | 'video') {
    if (!conversationId || isGroup || lock.current || current.current) return;

    lock.current=true;
    setBusy(true);

    try {
      await activateMedia(kind);

      const {data,error} = await supabase.rpc('start_kongo_call',{
        conversation_uuid:conversationId,
        media_kind:kind
      });

      if (error || !data) throw error || new Error('Appel impossible.');

      selectCall({
        id:String(data),
        conversation_id:conversationId,
        caller_id:userId,
        callee_id:'',
        kind,
        status:'ringing'
      });

      setMessage('Invitation envoyée...');
    } catch (error) {
      stopMedia();
      setMessage((error as {message?:string})?.message || 'Appel impossible.');
    } finally {
      lock.current=false;
      setBusy(false);
    }
  }

  async function decide(decision: 'accept' | 'decline' | 'end') {
    const active=current.current;
    if (!active || lock.current) return;

    lock.current=true;
    setBusy(true);

    try {
      if (decision==='accept') await activateMedia(active.kind);

      const {error} = await supabase.rpc('respond_kongo_call',{
        call_uuid:active.id,
        decision
      });

      if (error) throw error;

      if (decision==='accept') {
        selectCall({...active,status:'accepted'});
        setMessage('Connexion en cours...');
      } else {
        stopMedia();
        selectCall(null);
        setMessage('Appel terminé.');
      }
    } catch (error) {
      stopMedia();
      setMessage((error as {message?:string})?.message || 'Action impossible.');
    } finally {
      lock.current=false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (localVideo.current && media.current) {
      localVideo.current.srcObject=media.current;
    }
  },[call]);

  useEffect(() => {
    if (!call || call.status!=='accepted' || !media.current) return;

    let alive=true;
    let running=false;
    let sent=false;
    const active=call;

    async function negotiate() {
      if (!alive || running || !media.current) return;
      running=true;

      try {
        if (!peer.current) {
          const pc=new RTCPeerConnection({
            iceServers:[{urls:process.env.NEXT_PUBLIC_KONGO_STUN_URL || 'stun:stun.l.google.com:19302'}]
          });

          peer.current=pc;

          media.current.getTracks().forEach(track =>
            pc.addTrack(track,media.current!)
          );

          pc.ontrack=e=>{
            const stream=e.streams[0] || remote.current || new MediaStream();

            if (!e.streams[0]) stream.addTrack(e.track);

            remote.current=stream;

            if (remoteVideo.current) {
              remoteVideo.current.srcObject=stream;
            }
          };

          pc.onconnectionstatechange=()=>{
            if (pc.connectionState==='connected') {
              setMessage('Appel connecté');
            } else if (pc.connectionState==='failed') {
              setMessage('Connexion impossible. Un relais réseau peut être nécessaire.');
            }
          };
        }

        const pc=peer.current;

        async function publish(kind:'offer'|'answer') {
          await gatherIce(pc!);

          if (!alive) return;

          const sdp=pc!.localDescription?.sdp;
          if (!sdp) throw new Error('Signal indisponible.');

          const {error}=await supabase
            .from('kongo_call_signals')
            .insert({call_id:active.id,kind,sdp});

          if (error && error.code!=='23505') throw error;

          sent=true;
        }

        if (active.caller_id===userId) {
          if (!pc.localDescription) {
            await pc.setLocalDescription(await pc.createOffer());
          }

          if (!sent) await publish('offer');

          if (alive && !pc.remoteDescription) {
            const {data}=await supabase
              .from('kongo_call_signals')
              .select('sdp')
              .eq('call_id',active.id)
              .eq('kind','answer')
              .maybeSingle();

            if (alive && data) {
              await pc.setRemoteDescription({
                type:'answer',sdp:data.sdp
              });
            }
          }
        } else {
          if (!pc.remoteDescription) {
            const {data}=await supabase
              .from('kongo_call_signals')
              .select('sdp')
              .eq('call_id',active.id)
              .eq('kind','offer')
              .maybeSingle();

            if (!alive || !data) return;

            await pc.setRemoteDescription({
              type:'offer',sdp:data.sdp
            });
          }

          if (!pc.localDescription) {
            await pc.setLocalDescription(await pc.createAnswer());
          }

          if (!sent) await publish('answer');
        }
      } catch (error) {
        if (alive) {
          setMessage((error as {message?:string})?.message || 'Connexion en cours...');
        }
      } finally {
        running=false;
      }
    }

    void negotiate();
    const timer=setInterval(negotiate,1500);

    return ()=>{
      alive=false;
      clearInterval(timer);
    };
  },[call,supabase,userId]);

  function toggleMic() {
    media.current?.getAudioTracks().forEach(t=>{t.enabled=muted;});
    setMuted(!muted);
  }

  function toggleCamera() {
    media.current?.getVideoTracks().forEach(t=>{t.enabled=cameraOff;});
    setCameraOff(!cameraOff);
  }

  return (
    <section className="mb-4 space-y-3 rounded-xl bg-[#071426] p-3">

      {!call && conversationId && !isGroup && (
        <div className="flex flex-wrap gap-3">
          <button disabled={busy} onClick={()=>start('audio')}
            className="flex items-center gap-2 rounded-lg bg-[#10243c] p-3 text-[#e5bb64]">
            <Phone size={20}/> Appel audio
          </button>

          <button disabled={busy} onClick={()=>start('video')}
            className="flex items-center gap-2 rounded-lg bg-[#10243c] p-3 text-[#e5bb64]">
            <Video size={20}/> Appel vidéo
          </button>
        </div>
      )}

      {message && <p role="status" className="text-sm text-[#e5bb64]">{message}</p>}

      {call && (
        <>
          <p className="font-bold">
            Appel {call.kind==='video'?'vidéo':'audio'}
          </p>

          {call.status==='ringing' && call.callee_id===userId ? (
            <div className="flex gap-3">
              <button disabled={busy} onClick={()=>decide('accept')}
                className="rounded-lg bg-green-700 p-3 text-white">
                Accepter
              </button>
              <button disabled={busy} onClick={()=>decide('decline')}
                className="rounded-lg bg-red-700 p-3 text-white">
                Refuser
              </button>
            </div>
          ) : (
            <>
              <div className={call.kind==='video'?'grid grid-cols-2 gap-2':'sr-only'}>
                <video ref={localVideo} muted autoPlay playsInline
                  className="w-full rounded-xl bg-black"/>
                <video ref={remoteVideo} autoPlay playsInline
                  className="w-full rounded-xl bg-black"/>
              </div>

              <div className="flex flex-wrap gap-2">
                <button onClick={toggleMic} className="rounded-lg bg-[#10243c] p-3">
                  <Mic size={20}/> {muted?'Réactiver':'Couper le micro'}
                </button>

                {call.kind==='video' && (
                  <button onClick={toggleCamera}
                    className="rounded-lg bg-[#10243c] p-3">
                    <Video size={20}/> {cameraOff?'Activer':'Couper la caméra'}
                  </button>
                )}

                <button onClick={()=>void remoteVideo.current?.play().catch(()=>setMessage('Lecture audio indisponible.'))}
                  className="rounded-lg bg-[#10243c] p-3">
                  Activer le son
                </button>

                <button disabled={busy} onClick={()=>decide('end')}
                  className="flex items-center gap-2 rounded-lg bg-red-700 p-3 text-white">
                  <PhoneOff size={20}/> Raccrocher
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
