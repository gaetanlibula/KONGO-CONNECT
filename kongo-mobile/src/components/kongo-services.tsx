import { useEffect,useRef,useState } from 'react';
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
import { downloadVault } from '../lib/vault-download';

type Service =
  | 'descente'
  | 'certification'
  | 'protect'
  | 'vault'
  | 'premium'
  | 'advertising';

type Card = {
  id:string;
  title:string;
  body:string;
  action?:'profile'|'project'|'revoke'|'download';
  target?:string;
};

const services:{id:Service;label:string}[]=[
  {id:'descente',label:'KONGO DESCENTE'},
  {id:'certification',label:'CERTIFICATION'},
  {id:'protect',label:'KONGO PROTECT'},
  {id:'vault',label:'COFFRE-FORT'},
  {id:'premium',label:'KONGO PREMIUM'},
  {id:'advertising',label:'PUBLICITÉS'}
];

const statuses:Record<string,string>={
  submitted:'Demande transmise',
  reviewing:'En cours d’examen',
  quote_ready:'Devis disponible',
  quote_accepted:'Devis accepté',
  assigned:'Mission attribuée',
  accepted:'Mission acceptée',
  declined:'Mission refusée',
  report_ready:'Rapport disponible',
  closed:'Terminée',
  cancelled:'Annulée',
  pending:'En attente',
  verified:'Certifié',
  unverified:'Non certifié',
  rejected:'Refusé',
  open:'Signalement enregistré',
  resolved:'Traité',
  dismissed:'Classé'
};

function label(value:string) {
  return statuses[value] || value;
}

function date(value:string) {
  return new Date(value).toLocaleDateString('fr-FR');
}

function check<T>(result:{data:T;error:unknown}):T {
  if (result.error) throw result.error;
  return result.data;
}

function Button({
  title,onPress,disabled=false
}:{
  title:string;
  onPress:()=>void;
  disabled?:boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[s.button,disabled && {opacity:0.5}]}
    >
      <Text style={s.buttonText}>{title}</Text>
    </Pressable>
  );
}

export default function KongoServices({uid}:{uid:string}) {
  const [service,setService]=useState<Service>('descente');
  const [cards,setCards]=useState<Card[]>([]);
  const [subject,setSubject]=useState('');
  const [location,setLocation]=useState('');
  const [details,setDetails]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [refresh,setRefresh]=useState(0);
  const lock=useRef(false);

  useEffect(()=>{
    let active=true;

    setCards([]);
    setLoading(true);
    setError('');

    async function load() {
      try {
        const {data:auth,error:authError} =
          await supabase.auth.getUser();

        if (authError) throw authError;

        if (
          auth.user?.id!==uid ||
          !auth.user.email_confirmed_at
        ) throw new Error();

        const result:Card[]=[];

        if (service==='descente') {
          const requests=check(
            await supabase.from('descent_requests')
              .select('id,subject,location,status,quote_amount,quote_currency')
              .eq('requester_id',uid)
              .order('created_at',{ascending:false})
              .limit(50)
          ) || [];

          for (const r of requests) {
            result.push({
              id:r.id,
              title:r.subject,
              body:r.location+'\n'+label(r.status)+
                (r.quote_amount!==null
                  ?`\nDevis : ${r.quote_amount} ${r.quote_currency}`
                  :'')
            });
          }

          const missions=check(
            await supabase.from('descent_missions')
              .select('id,mode,status,requester_id,expert_id')
              .or(`requester_id.eq.${uid},expert_id.eq.${uid}`)
              .order('created_at',{ascending:false})
              .limit(50)
          ) || [];

          for (const m of missions) {
            result.push({
              id:m.id,
              title:'Mission KONGO DESCENTE',
              body:label(m.status)+'\n'+
                (m.mode==='test'?'Simulation':'Mode réel')+'\n'+
                (m.expert_id===uid?'Expert':'Demandeur')
            });
          }

        } else if (service==='certification') {
          const verification=check(
            await supabase.from('profile_verifications')
              .select('status')
              .eq('user_id',uid)
              .maybeSingle()
          );

          const status=verification?.status || 'unverified';

          result.push({
            id:'profile',
            title:'Certification de mon profil',
            body:label(status),
            action:['unverified','rejected'].includes(status)
              ?'profile':undefined,
            target:uid
          });

          const projects=check(
            await supabase.from('projects')
              .select('id,title')
              .eq('owner_id',uid)
              .limit(50)
          ) || [];

          let certifications:Record<string,string>={};

          if (projects.length) {
            const verified=check(
              await supabase.from('project_certifications')
                .select('project_id,status')
                .in('project_id',projects.map(p=>p.id))
            ) || [];

            for (const item of verified) {
              certifications[item.project_id]=item.status;
            }
          }

          for (const p of projects) {
            const value=certifications[p.id] || 'unverified';

            result.push({
              id:p.id,
              title:p.title,
              body:label(value),
              action:status==='verified' &&
                ['unverified','rejected'].includes(value)
                  ?'project':undefined,
              target:p.id
            });
          }

        } else if (service==='protect') {
          const reports=check(
            await supabase.from('reports')
              .select('id,target_type,reason,status,created_at')
              .eq('reporter_id',uid)
              .order('created_at',{ascending:false})
              .limit(100)
          ) || [];

          for (const r of reports) {
            result.push({
              id:r.id,
              title:'Signalement — '+r.target_type,
              body:r.reason+'\n'+label(r.status)+'\n'+date(r.created_at)
            });
          }

        } else if (service==='vault') {
          const documents=check(
            await supabase.from('project_deposits')
              .select('id,filename,file_size,created_at')
              .eq('owner_id',uid)
              .order('created_at',{ascending:false})
              .limit(100)
          ) || [];

          for (const d of documents) {
            result.push({
              id:d.id,
              title:d.filename,
              action:'download',
              target:d.id,
              body:`Document personnel — ${Math.ceil(Number(d.file_size)/1024)} Ko`
                +'\n'+date(d.created_at)
            });
          }

          const grants=check(
            await supabase.from('project_vault_grants')
              .select('id,deposit_id,owner_id,recipient_id,expires_at,revoked_at')
              .or(`owner_id.eq.${uid},recipient_id.eq.${uid}`)
              .limit(100)
          ) || [];

          for (const g of grants) {
            const valid=!g.revoked_at &&
              Date.parse(g.expires_at)>Date.now();

            result.push({
              id:g.id,
              title:g.owner_id===uid?'Autorisation accordée':'Autorisation reçue',
              body:(valid?'Non expirée — sous réserve des droits serveur':'Terminée')+
                '\nExpiration : '+date(g.expires_at),
              action:g.owner_id===uid && valid?'revoke':undefined,
              target:g.id
            });
          }

          const receivedIds=Array.from(new Set(
            grants
              .filter(g=>
                g.recipient_id===uid &&
                g.owner_id!==uid &&
                !g.revoked_at &&
                Date.parse(g.expires_at)>Date.now()
              )
              .map(g=>g.deposit_id)
          ));

          if(receivedIds.length) {
            const received=check(
              await supabase.from('project_deposits')
                .select('id,filename,file_size,created_at')
                .in('id',receivedIds)
                .limit(100)
            ) || [];

            for(const d of received) {
              result.push({
                id:'received-'+d.id,
                title:d.filename,
                body:'Document partagé avec vous',
                action:'download',
                target:d.id
              });
            }
          }

        } else if (service==='premium') {
          const membership=check(
            await supabase.from('premium_entitlements')
              .select('valid_until')
              .eq('user_id',uid)
              .maybeSingle()
          );

          const enabled=Boolean(
            membership &&
            Date.parse(membership.valid_until)>Date.now()
          );

          result.push({
            id:'premium',
            title:enabled?'KONGO PREMIUM ACTIF':'COMPTE STANDARD',
            body:membership
              ?'Date de fin : '+date(membership.valid_until)
              :'Aucun abonnement Premium actif.'
          });

        } else {
          const now=new Date().toISOString();

          const campaigns=check(
            await supabase.from('advertising_campaigns')
              .select('id,advertiser,title,body')
              .eq('status','published')
              .lte('starts_at',now)
              .gt('ends_at',now)
              .order('created_at',{ascending:false})
              .limit(20)
          ) || [];

          for (const ad of campaigns) {
            result.push({
              id:ad.id,
              title:'PUBLICITÉ — '+ad.title,
              body:ad.advertiser+'\n'+ad.body
            });
          }
        }

        if(active) setCards(result);

      } catch {
        if(active) setError('Service indisponible. Réessayez.');
      } finally {
        if(active) setLoading(false);
      }
    }

    void load();

    return ()=>{active=false;};

  },[uid,service,refresh]);

  async function execute(
    action:()=>PromiseLike<{error:unknown}>,
    message:string,
    clear=false
  ) {
    if(lock.current) return;

    lock.current=true;
    setBusy(true);
    setError('');
    setNotice('');

    try {
      const {data:auth,error:authError} =
          await supabase.auth.getUser();

        if (authError) throw authError;

      if(
        auth.user?.id!==uid ||
        !auth.user.email_confirmed_at
      ) throw new Error();

      const result=await action();

      if(result.error) throw result.error;

      if(clear) {
        setSubject('');
        setLocation('');
        setDetails('');
      }

      setNotice(message);
      setRefresh(n=>n+1);

    } catch {
      setError('Opération refusée ou indisponible.');
    } finally {
      lock.current=false;
      setBusy(false);
    }
  }

  function submitDescent() {
    if (
      subject.trim().length<3 ||
      location.trim().length<3 ||
      details.trim().length<10
    ) {
      setError('Veuillez compléter les trois champs.');
      return;
    }

    Alert.alert(
      'Confirmer la demande',
      'Aucun paiement ne sera effectué par cette demande.',
      [
        {text:'Annuler',style:'cancel'},
        {
          text:'Confirmer',
          onPress:()=>void execute(
            ()=>supabase.from('descent_requests').insert({
              requester_id:uid,
              subject:subject.trim(),
              location:location.trim(),
              details:details.trim()
            }),
            'Votre demande a été transmise.',true
          )
        }
      ]
    );
  }

  function runAction(card:Card) {
    if(card.action==='download' && card.target) {
      const target=card.target;

      Alert.alert(
        'Télécharger le document',
        'Une copie exportée ne pourra plus être révoquée.',
        [
          {text:'Annuler',style:'cancel'},
          {
            text:'Continuer',
            onPress:()=>void execute(
              async()=>{
                await downloadVault(uid,target);
                return {error:null};
              },
              'Opération de téléchargement terminée.'
            )
          }
        ]
      );

    } else if(card.action==='profile') {
      void execute(
        ()=>supabase.rpc('request_profile_verification'),
        'Demande de certification transmise.'
      );

    } else if(card.action==='project' && card.target) {
      void execute(
        ()=>supabase.rpc('kc_request_certification',{
          p_kind:'project',
          p_target:card.target
        }),
        'Demande de certification du projet transmise.'
      );

    } else if(card.action==='revoke' && card.target) {
      Alert.alert(
        'Révoquer cet accès ?',
        'Cela ne supprimera pas les copies déjà téléchargées.',
        [
          {text:'Annuler',style:'cancel'},
          {
            text:'Révoquer',
            style:'destructive',
            onPress:()=>void execute(
              ()=>supabase.rpc('kc_vault_revoke',{
                p_grant:card.target
              }),
              'Autorisation révoquée.'
            )
          }
        ]
      );
    }
  }

  return (
    <View style={s.section}>
      <Text style={s.heading}>Services KONGO CONNECT</Text>

      {services.map(item=>(
        <Pressable
          key={item.id}
          style={[
            s.tab,
            service===item.id && {backgroundColor:'#e5bb64'}
          ]}
          disabled={busy}
          onPress={()=>{
            setService(item.id);
            setNotice('');
          }}
        >
          <Text style={{
            fontWeight:'800',
            color:service===item.id?'#071426':'#ffffff'
          }}>
            {item.label}
          </Text>
        </Pressable>
      ))}

      {service==='descente' && (
        <View style={s.card}>
          <Text style={s.heading}>Nouvelle intervention</Text>
          <TextInput
            value={subject}
            onChangeText={setSubject}
            placeholder="Objet de la demande"
            placeholderTextColor="#90a3b8"
            maxLength={160}
            style={s.input}
          />
          <TextInput
            value={location}
            onChangeText={setLocation}
            placeholder="Lieu de l’intervention"
            placeholderTextColor="#90a3b8"
            maxLength={200}
            style={s.input}
          />
          <TextInput
            value={details}
            onChangeText={setDetails}
            placeholder="Description de votre besoin"
            placeholderTextColor="#90a3b8"
            multiline
            maxLength={5000}
            style={s.input}
          />
          <Button
            title="Transmettre ma demande"
            onPress={submitDescent}
            disabled={busy}
          />
        </View>
      )}

      <Button
        title="Actualiser"
        onPress={()=>setRefresh(n=>n+1)}
        disabled={busy || loading}
      />

      {!!error && <Text style={s.error}>{error}</Text>}
      {!!notice && <Text style={s.success}>{notice}</Text>}

      {loading ? (
        <ActivityIndicator color="#e5bb64"/>
      ) : (
        <>
          {!cards.length && (
            <Text style={s.body}>Aucun élément disponible.</Text>
          )}

          {cards.map(card=>(
            <View key={card.id} style={s.card}>
              <Text style={s.heading}>{card.title}</Text>
              <Text style={s.body}>{card.body}</Text>

              {!!card.action && (
                <Button
                  title={card.action==='revoke'
                    ?'Révoquer l’accès'
                    :card.action==='download'
                      ?'Télécharger le document'
                      :'Demander la certification'}
                  disabled={busy}
                  onPress={()=>runAction(card)}
                />
              )}
            </View>
          ))}

          {service==='vault' && (
            <Text style={s.body}>
              Téléchargement sécurisé disponible sur mobile.
              Le dépôt de nouveaux documents reste accessible
              depuis la plateforme web.
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const s=StyleSheet.create({
  section:{gap:12},
  card:{
    backgroundColor:'#10243c',
    borderRadius:16,
    padding:18,
    gap:12
  },
  heading:{color:'#e5bb64',fontSize:19,fontWeight:'800'},
  body:{color:'#e2e8f0',fontSize:15,lineHeight:22},
  tab:{
    backgroundColor:'#10243c',
    padding:15,
    borderRadius:12
  },
  input:{
    backgroundColor:'#071426',
    color:'#ffffff',
    borderColor:'#334155',
    borderWidth:1,
    borderRadius:12,
    padding:13
  },
  button:{
    backgroundColor:'#e5bb64',
    padding:13,
    borderRadius:12,
    alignItems:'center'
  },
  buttonText:{color:'#071426',fontWeight:'800'},
  success:{color:'#86efac'},
  error:{color:'#fca5a5'}
});
