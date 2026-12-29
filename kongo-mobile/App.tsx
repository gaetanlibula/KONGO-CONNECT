import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView
} from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './src/lib/supabase';

type Profile = {
  full_name: string | null;
  headline: string | null;
  city: string | null;
  sector: string | null;
};

const gold = '#e5bb64';
const dark = '#071426';
const panel = '#10243c';

function MobileApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [verified, setVerified] = useState(false);
  const [checking, setChecking] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const {data: {subscription}} =
      supabase.auth.onAuthStateChange((_event, next) => {
        setSession(next);
        setInitializing(false);
      });

    const listener = AppState.addEventListener(
      'change',
      state => {
        if (state === 'active') {
          supabase.auth.startAutoRefresh();
          setRefresh(n => n + 1);
        } else {
          supabase.auth.stopAutoRefresh();
        }
      }
    );

    if (AppState.currentState === 'active') {
      supabase.auth.startAutoRefresh();
    }

    return () => {
      subscription.unsubscribe();
      listener.remove();
      supabase.auth.stopAutoRefresh();
    };
  }, []);

  useEffect(() => {
    let active = true;

    setVerified(false);
    setProfile(null);

    if (!session) {
      setChecking(false);
      return;
    }

    setChecking(true);

    async function checkAccount() {
      try {
        const {data, error: authError} =
          await supabase.auth.getUser();

        if (authError || !data.user?.email_confirmed_at) {
          throw new Error('Compte non confirmé ou indisponible.');
        }

        const {data: member, error: profileError} =
          await supabase
            .from('profiles')
            .select('full_name,headline,city,sector')
            .eq('id', data.user.id)
            .maybeSingle();

        if (profileError || !member) {
          throw new Error('Profil membre indisponible.');
        }

        if (active) {
          setProfile(member);
          setVerified(true);
          setError('');
        }
      } catch {
        if (active) {
          setError('Impossible de vérifier votre compte.');
        }
      } finally {
        if (active) setChecking(false);
      }
    }

    void checkAccount();

    return () => { active = false; };
  }, [session?.access_token, refresh]);

  async function connect() {
    if (!email.trim() || !password) {
      setError('Renseignez votre adresse et votre mot de passe.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      const {error: authError} =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });

      if (authError) {
        setError('Connexion impossible. Vérifiez vos identifiants.');
      } else {
        setPassword('');
      }
    } catch {
      setError('Connexion réseau indisponible.');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);

    try {
      const {error: logoutError} =
        await supabase.auth.signOut({scope:'local'});

      if (logoutError) {
        setError('Déconnexion impossible. Réessayez.');
      } else {
        setProfile(null);
        setPassword('');
        setError('');
      }
    } catch {
      setError('Déconnexion impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function openWeb() {
    try {
      await Linking.openURL(
        'https://kongo-connect.onrender.com/connexion'
      );
    } catch {
      setError('Impossible d’ouvrir le navigateur.');
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />

      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <Image
            source={require('./assets/icon.png')}
            style={styles.logo}
          />
          <Text style={styles.title}>KONGO CONNECT</Text>
          <Text style={styles.subtitle}>
            Un espace pour unir les entrepreneurs
          </Text>
        </View>

        {initializing || checking ? (
          <ActivityIndicator size="large" color={gold} />
        ) : !session ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Connectez-vous</Text>

            <Text style={styles.label}>Adresse e-mail</Text>

            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              placeholder="Votre adresse e-mail"
              placeholderTextColor="#8092a8"
            />

            <Text style={styles.label}>Mot de passe</Text>

            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!visible}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              placeholder="Votre mot de passe"
              placeholderTextColor="#8092a8"
            />

            <Pressable onPress={() => setVisible(v => !v)}>
              <Text style={styles.link}>
                {visible ? 'Masquer' : 'Afficher'} le mot de passe
              </Text>
            </Pressable>

            <Pressable
              style={[styles.button, busy && {opacity:0.5}]}
              disabled={busy}
              onPress={connect}
            >
              <Text style={styles.buttonText}>
                {busy ? 'Connexion...' : 'Me connecter'}
              </Text>
            </Pressable>

            <Pressable onPress={openWeb}>
              <Text style={styles.link}>
                Inscription ou mot de passe oublié
              </Text>
            </Pressable>
          </View>
        ) : verified && profile ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Espace membre</Text>

            <Text style={styles.name}>
              Bienvenue, {profile.full_name || 'entrepreneur'}
            </Text>

            <Text style={styles.label}>
              {profile.headline || 'Membre KONGO CONNECT'}
            </Text>

            <Text style={styles.label}>
              {session.user.email}
            </Text>

            {!!profile.city && (
              <Text style={styles.label}>
                Ville : {profile.city}
              </Text>
            )}

            {!!profile.sector && (
              <Text style={styles.label}>
                Secteur : {profile.sector}
              </Text>
            )}

            <Text style={styles.confirmed}>
              Adresse e-mail confirmée
            </Text>

            <Pressable style={styles.button} onPress={openWeb}>
              <Text style={styles.buttonText}>
                Ouvrir la plateforme web
              </Text>
            </Pressable>

            <Pressable onPress={logout} disabled={busy}>
              <Text style={styles.link}>Me déconnecter</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.heading}>Vérification du compte</Text>

            <Pressable
              style={styles.button}
              onPress={() => setRefresh(n => n + 1)}
            >
              <Text style={styles.buttonText}>Réessayer</Text>
            </Pressable>

            <Pressable onPress={logout} disabled={busy}>
              <Text style={styles.link}>Me déconnecter</Text>
            </Pressable>
          </View>
        )}

        {!!error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MobileApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {flex:1, backgroundColor:dark},
  container: {flexGrow:1, padding:22, gap:24, justifyContent:'center'},
  brand: {alignItems:'center', gap:10},
  logo: {width:96, height:96, borderRadius:20},
  title: {fontSize:26, fontWeight:'900', color:gold},
  subtitle: {color:'#aebdd0', textAlign:'center', fontSize:15},
  card: {backgroundColor:panel, borderRadius:24, padding:22, gap:15},
  heading: {fontSize:25, fontWeight:'800', color:'#ffffff'},
  name: {fontSize:20, fontWeight:'700', color:gold},
  label: {color:'#e2e8f0', fontSize:15},
  input: {
    backgroundColor:dark,
    color:'white',
    borderWidth:1,
    borderColor:'#334155',
    borderRadius:12,
    padding:16,
    fontSize:16
  },
  button: {
    backgroundColor:gold,
    borderRadius:14,
    padding:16,
    alignItems:'center'
  },
  buttonText: {fontSize:16, fontWeight:'800', color:dark},
  link: {color:gold, paddingVertical:8, fontSize:15},
  confirmed: {color:'#86efac', fontWeight:'600'},
  error: {color:'#fca5a5', textAlign:'center'}
});
