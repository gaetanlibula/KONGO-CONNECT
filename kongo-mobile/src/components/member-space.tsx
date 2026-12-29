import NativeCalls from './native-calls';
import {VoiceComposer,VoicePlayer} from './voice-messages';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { supabase } from '../lib/supabase';
import KongoServices from './kongo-services';
import {FeedMediaComposer,FeedMediaViewer} from './feed-media';

type Profile = {
  full_name: string | null;
  headline: string | null;
  city: string | null;
  sector: string | null;
};

type Tab =
  | 'feed'
  | 'network'
  | 'projects'
  | 'messages'
  | 'notifications'
  | 'profile'
  | 'services';

type Detail = {
  id: string;
  kind: 'chat' | 'comments';
  title: string;
};

type Row = {
  id: string;
  title?: string;
  body?: string;
  description?: string;
  full_name?: string;
  headline?: string;
  sector?: string;
  city?: string;
  country_code?: string;
  author_id?: string;
  sender_id?: string;
  voice_path?: string | null;
  voice_seconds?: number | null;
  created_at?: string;
  read_at?: string | null;
  media_kind?: string | null;
  media_path?: string | null;
  is_group?: boolean;
};

const tabs: {id: Tab; label:string}[] = [
  {id:'feed',label:'Actualités'},
  {id:'network',label:'Réseau'},
  {id:'projects',label:'Projets'},
  {id:'messages',label:'Messages'},
  {id:'notifications',label:'Notifications'},
  {id:'services',label:'Services KONGO'},
  {id:'profile',label:'Mon profil'}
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

function Screen({
  uid,tab,detail,openDetail
}:{
  uid:string;
  tab:Tab;
  detail:Detail|null;
  openDetail:(value:Detail)=>void;
}) {
  const [rows,setRows]=useState<Row[]>([]);
  const [names,setNames]=useState<Record<string,string>>({});
  const [likes,setLikes]=useState<string[]>([]);
  const [draft,setDraft]=useState('');
  const [search,setSearch]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [refresh,setRefresh]=useState(0);
  const locked=useRef(false);

  useEffect(()=>{
    let active=true;

    async function load() {
      setLoading(true);
      setError('');

      try {
        const {data:auth,error:authError}=
          await supabase.auth.getUser();

        if (
          authError ||
          auth.user?.id!==uid ||
          !auth.user.email_confirmed_at
        ) throw new Error();

        let result;

        if (detail?.kind==='comments') {
          result=await supabase.from('feed_comments')
            .select('id,author_id,body,created_at')
            .eq('post_id',detail.id)
            .eq('hidden',false)
            .order('created_at',{ascending:false})
            .limit(100);

        } else if (detail?.kind==='chat') {
          result=await supabase.from('messages')
            .select('id,sender_id,body,created_at,voice_path,voice_seconds')
            .eq('conversation_id',detail.id)
            .order('created_at',{ascending:false})
            .limit(100);

        } else if (tab==='feed') {
          result=await supabase.from('feed_posts')
            .select('id,author_id,body,media_kind,media_path,created_at')
            .eq('hidden',false)
            .order('created_at',{ascending:false})
            .limit(40);

        } else if (tab==='network') {
          result=await supabase.from('profiles')
            .select('id,full_name,headline,city,sector,country_code')
            .eq('directory_visible',true)
            .order('full_name')
            .limit(100);

        } else if (tab==='projects') {
          result=await supabase.from('projects')
            .select('id,title,description,sector,city,created_at')
            .eq('status','published')
            .eq('visibility','public')
            .eq('hidden',false)
            .order('created_at',{ascending:false})
            .limit(100);

        } else if (tab==='messages') {
          result=await supabase.from('conversations')
            .select('id,title,is_group,created_at')
            .order('created_at',{ascending:false})
            .limit(100);

        } else {
          result=await supabase.from('member_notifications')
            .select('id,title,created_at,read_at')
            .eq('recipient_id',uid)
            .order('created_at',{ascending:false})
            .limit(100);
        }

        if (result.error) throw result.error;

        const loaded=(result.data || []) as unknown as Row[];

        const authorIds=Array.from(new Set(
          loaded
            .map(r=>r.author_id || r.sender_id)
            .filter((id):id is string=>Boolean(id))
        ));

        const authors:Record<string,string>={};

        if (authorIds.length) {
          const {data:people}=await supabase.from('profiles')
            .select('id,full_name')
            .in('id',authorIds);

          for (const p of people || []) {
            authors[p.id]=p.full_name;
          }
        }

        let liked:string[]=[];

        if (tab==='feed' && !detail && loaded.length) {
          const {data,error:likeError}=
            await supabase.from('feed_likes')
              .select('post_id')
              .eq('user_id',uid)
              .in('post_id',loaded.map(r=>r.id));

          if (likeError) throw likeError;

          liked=(data || []).map(r=>r.post_id);
        }

        if (active) {
          setRows(loaded);
          setNames(authors);
          setLikes(liked);
        }
      } catch {
        if (active) {
          setRows([]);
          setError('Chargement impossible. Réessayez.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return ()=>{active=false;};

  },[uid,tab,detail?.id,detail?.kind,refresh]);

  const chatId=detail?.kind==='chat'?detail.id:null;

  useEffect(()=>{
    if(!chatId) return;

    const channel=supabase
      .channel('mobile-chat-'+uid+'-'+chatId)
      .on(
        'postgres_changes',
        {
          event:'INSERT',
          schema:'public',
          table:'messages',
          filter:'conversation_id=eq.'+chatId
        },
        ()=>setRefresh(n=>n+1)
      )
      .subscribe();

    return ()=>{
      void supabase.removeChannel(channel);
    };
  },[uid,chatId]);

  useEffect(()=>{
    if(tab!=='notifications' || detail) return;

    const timer=setInterval(()=>{
      setRefresh(n=>n+1);
    },30000);

    return ()=>clearInterval(timer);
  },[tab,detail]);

  async function execute(
    action:()=>PromiseLike<{error:unknown}>,
    success:string,
    clear=false
  ) {
    if (locked.current) return;

    locked.current=true;
    setBusy(true);
    setError('');
    setNotice('');

    try {
      const {data,error:authError}=await supabase.auth.getUser();

      if (
        authError ||
        data.user?.id!==uid ||
        !data.user.email_confirmed_at
      ) throw new Error();

      const result=await action();

      if (result.error) throw result.error;

      if (clear) setDraft('');

      setNotice(success);
      setRefresh(n=>n+1);

    } catch {
      setError('Opération indisponible. Réessayez.');
    } finally {
      locked.current=false;
      setBusy(false);
    }
  }

  function publish() {
    const body=draft.trim();
    if (!body) return;

    if (detail?.kind==='chat') {
      void execute(
        ()=>supabase.from('messages').insert({
          conversation_id:detail.id,
          sender_id:uid,
          body
        }),
        'Message envoyé.',true
      );
    } else if (detail?.kind==='comments') {
      void execute(
        ()=>supabase.from('feed_comments').insert({
          post_id:detail.id,
          author_id:uid,
          body
        }),
        'Commentaire publié.',true
      );
    } else {
      void execute(
        ()=>supabase.from('feed_posts').insert({
          author_id:uid,
          category:'publication',
          body
        }),
        'Publication enregistrée.',true
      );
    }
  }

  function toggleLike(id:string) {
    const already=likes.includes(id);

    void execute(
      ()=>already
        ? supabase.from('feed_likes')
            .delete()
            .eq('post_id',id)
            .eq('user_id',uid)
        : supabase.from('feed_likes').insert({
            post_id:id,user_id:uid
          }),
      already?'Mention retirée.':'Mention enregistrée.'
    );
  }

  function report(id:string,type:string) {
    const send=(reason:string)=>{
      void execute(
        ()=>supabase.from('reports').insert({
          reporter_id:uid,
          target_type:type,
          target_id:id,
          reason
        }),
        'Signalement transmis à la modération.'
      );
    };

    Alert.alert(
      'Signaler ce contenu',
      'Choisissez le motif du signalement.',
      [
        {text:'Annuler',style:'cancel'},
        {text:'Contenu abusif',onPress:()=>send('Contenu abusif')},
        {text:'Spam ou fraude',onPress:()=>send('Spam ou fraude')}
      ]
    );
  }

  const compose=tab==='feed' || Boolean(detail);
  const filtered=rows.filter(r=>
    [
      r.title,r.full_name,r.headline,r.sector,r.city,
      r.body,r.description
    ].join(' ').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <View style={s.section}>
      <Button
        label="Actualiser"
        onPress={()=>setRefresh(n=>n+1)}
        disabled={loading || busy}
      />

      {compose && (
        <View style={s.card}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            multiline
            maxLength={detail?.kind==='comments'?4000:10000}
            placeholder={
              detail?.kind==='chat'
                ?'Écrire un message...'
                :detail?.kind==='comments'
                  ?'Ajouter un commentaire...'
                  :'Partager une actualité...'
            }
            placeholderTextColor="#93a5ba"
            style={s.input}
          />

          <Button
            label={detail?.kind==='chat'?'Envoyer':'Publier'}
            disabled={busy || !draft.trim()}
            onPress={publish}
          />
        </View>
      )}

      {detail?.kind==='chat' && (
        <VoiceComposer
          key={detail.id}
          uid={uid}
          conversationId={detail.id}
          onSent={()=>setRefresh(n=>n+1)}
        />
      )}

      {tab==='feed' && !detail && (
        <FeedMediaComposer
          uid={uid}
          onPosted={()=>setRefresh(n=>n+1)}
        />
      )}

      {!detail && (tab==='network' || tab==='projects') && (
        <>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Rechercher dans la liste..."
            placeholderTextColor="#93a5ba"
            style={s.input}
          />
          <Text style={s.small}>
            Recherche parmi les 100 éléments chargés.
          </Text>
        </>
      )}

      {!!error && <Text style={s.error}>{error}</Text>}
      {!!notice && <Text style={s.success}>{notice}</Text>}

      {loading ? (
        <ActivityIndicator color="#e5bb64"/>
      ) : (
        <>
          {!filtered.length && (
            <Text style={s.small}>Aucun élément disponible.</Text>
          )}

          {filtered.map(row=>(
            <View key={row.id} style={s.card}>

              <Text style={s.heading}>
                {row.full_name ||
                  row.title ||
                  names[row.author_id || row.sender_id || ''] ||
                  (tab==='messages' && !detail
                    ? `Conversation ${row.id.slice(0,6)}`
                    : row.sender_id===uid?'Vous':'Membre KONGO CONNECT')}
              </Text>

              {!!row.headline && <Text style={s.body}>{row.headline}</Text>}
              {!!row.sector && <Text style={s.small}>{row.sector}</Text>}
              {!!row.city && <Text style={s.small}>{row.city}</Text>}
              {row.voice_path &&
                typeof row.voice_seconds==='number' ? (
                <VoicePlayer
                  messageId={row.id}
                  path={row.voice_path}
                  seconds={row.voice_seconds}
                />
              ) : (
                !!row.body && <Text style={s.body}>{row.body}</Text>
              )}

              {!!row.description && (
                <Text style={s.body}>{row.description}</Text>
              )}

              {!!row.media_kind && !!row.media_path && (
                <FeedMediaViewer
                  postId={row.id}
                  kind={row.media_kind}
                  path={row.media_path}
                />
              )}

              {!!row.created_at && (
                <Text style={s.small}>
                  {new Date(row.created_at).toLocaleString('fr-FR')}
                </Text>
              )}

              {tab==='feed' && !detail && (
                <>
                  <Button
                    label={likes.includes(row.id)?'Retirer J’aime':'J’aime'}
                    disabled={busy}
                    onPress={()=>toggleLike(row.id)}
                  />

                  <Button
                    label="Commentaires"
                    onPress={()=>openDetail({
                      id:row.id,
                      kind:'comments',
                      title:'Commentaires'
                    })}
                  />

                  <Button
                    label="Signaler"
                    disabled={busy}
                    onPress={()=>report(row.id,'feed_post')}
                  />
                </>
              )}

              {detail?.kind==='comments' && (
                <Button
                  label="Signaler"
                  disabled={busy}
                  onPress={()=>report(row.id,'feed_comment')}
                />
              )}

              {tab==='network' && row.id!==uid && (
                <>
                  <Button
                    label="Nouvelle conversation"
                    disabled={busy}
                    onPress={()=>Alert.alert(
                      'Créer une conversation privée',
                      row.full_name || 'Entrepreneur',
                      [
                        {text:'Annuler',style:'cancel'},
                        {
                          text:'Créer',
                          onPress:()=>void execute(
                            async()=>{
                              const response=await supabase.rpc(
                                'start_conversation',{
                                  participant_ids:[row.id],
                                  conversation_title:
                                    (row.full_name || 'Conversation privée')
                                      .slice(0,160)
                                }
                              );

                              if(!response.error && response.data) {
                                openDetail({
                                  id:response.data,
                                  kind:'chat',
                                  title:row.full_name || 'Conversation privée'
                                });
                              }

                              return response;
                            },
                            'Conversation créée.'
                          )
                        }
                      ]
                    )}
                  />

                  <Button
                    label="Signaler le profil"
                    disabled={busy}
                    onPress={()=>report(row.id,'profile')}
                  />
                </>
              )}

              {tab==='projects' && (
                <Button
                  label="Signaler le projet"
                  disabled={busy}
                  onPress={()=>report(row.id,'project')}
                />
              )}

              {detail?.kind==='chat' && row.sender_id!==uid && (
                <Button
                  label="Signaler le message"
                  disabled={busy}
                  onPress={()=>report(row.id,'message')}
                />
              )}

              {tab==='messages' && !detail && (
                <Button
                  label="Ouvrir la conversation"
                  onPress={()=>openDetail({
                    id:row.id,
                    kind:'chat',
                    title:row.title ||
                      (row.is_group?'Groupe':'Conversation privée')
                  })}
                />
              )}

              {tab==='notifications' && !row.read_at && (
                <Button
                  label="Marquer comme lue"
                  disabled={busy}
                  onPress={()=>void execute(
                    ()=>supabase.from('member_notifications')
                      .update({read_at:new Date().toISOString()})
                      .eq('id',row.id)
                      .eq('recipient_id',uid),
                    'Notification marquée comme lue.'
                  )}
                />
              )}

            </View>
          ))}
        </>
      )}
    </View>
  );
}

export default function MemberSpace({
  uid,email,profile,logout,openWeb
}:{
  uid:string;
  email:string;
  profile:Profile;
  logout:()=>void;
  openWeb:()=>void;
}) {
  const [tab,setTab]=useState<Tab>('feed');
  const [detail,setDetail]=useState<Detail|null>(null);

  return (
    <View style={s.section}>
      <Text style={s.welcome}>
        Bienvenue, {profile.full_name || 'entrepreneur'}
      </Text>

      <View style={s.navigation}>
        {tabs.map(item=>(
          <Pressable
            key={item.id}
            style={[
              s.tab,
              tab===item.id && {backgroundColor:'#e5bb64'}
            ]}
            onPress={()=>{
              setTab(item.id);
              setDetail(null);
            }}
          >
            <Text style={{
              color:tab===item.id?'#071426':'#ffffff',
              fontWeight:'700'
            }}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <NativeCalls
        key={uid}
        uid={uid}
        conversationId={
          detail?.kind==='chat'?detail.id:undefined
        }
      />

      {detail && (
        <>
          <Button label="Retour" onPress={()=>setDetail(null)}/>
          <Text style={s.heading}>{detail.title}</Text>
        </>
      )}

      {tab==='services' ? (
        <KongoServices key={uid} uid={uid}/>
      ) : tab==='profile' ? (
        <View style={s.card}>
          <Text style={s.heading}>{profile.full_name}</Text>
          <Text style={s.body}>{email}</Text>
          <Text style={s.body}>{profile.headline}</Text>
          <Text style={s.body}>{profile.city}</Text>
          <Text style={s.body}>{profile.sector}</Text>

          <Button label="Ouvrir la plateforme web" onPress={openWeb}/>
          <Button label="Me déconnecter" onPress={logout}/>
        </View>
      ) : (
        <Screen
          key={`${uid}-${tab}-${detail?.id || ''}`}
          uid={uid}
          tab={tab}
          detail={detail}
          openDetail={value=>{
            if(value.kind==='chat') setTab('messages');
            setDetail(value);
          }}
        />
      )}
    </View>
  );
}

const s=StyleSheet.create({
  section:{gap:16},
  navigation:{flexDirection:'row',flexWrap:'wrap',gap:8},
  tab:{backgroundColor:'#10243c',padding:12,borderRadius:10},
  welcome:{color:'#e5bb64',fontSize:21,fontWeight:'800'},
  card:{backgroundColor:'#10243c',padding:17,borderRadius:17,gap:12},
  heading:{color:'#e5bb64',fontSize:17,fontWeight:'800'},
  body:{color:'#ffffff',fontSize:15,lineHeight:22},
  small:{color:'#aebdd0',fontSize:12},
  input:{
    backgroundColor:'#071426',
    borderColor:'#334155',
    borderWidth:1,
    borderRadius:12,
    color:'#ffffff',
    padding:14,
    minHeight:48
  },
  button:{
    backgroundColor:'#e5bb64',
    padding:12,
    borderRadius:10,
    alignItems:'center'
  },
  buttonText:{color:'#071426',fontWeight:'800'},
  error:{color:'#fca5a5'},
  success:{color:'#86efac'}
});
