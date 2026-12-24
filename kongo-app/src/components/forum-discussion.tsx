'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { createClient } from '@/lib/supabase';
import { Send, Users, RefreshCw, Trash2, Mic, Square, Volume2, Languages } from 'lucide-react';
import { LANGUAGES } from '@/lib/languages';
import { Pencil, Check, X, Clock, ThumbsUp, Reply } from 'lucide-react';
import { speakText } from '@/lib/speech';
import MediaAttachments from '@/components/media-attachments';
import EmojiPicker from '@/components/emoji-picker';
import ForumMediaView from '@/components/forum-media-view';
import {
  uploadForumMedia,
  validateForumMedia
} from '@/lib/forum-media';

type RecognitionSession = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>
  }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

const TOPICS = [
  ['discussion', 'Discussions'],
  ['experience', 'Expériences'],
  ['investissement', 'Investissements'],
  ['projet', 'Projets et opportunités']
] as const;

type Post = {
  id: string;
  author_id: string;
  body: string;
  topic: string;
  created_at: string;
  edited_at?: string | null;
  reply_to?: string | null;
  authorName?: string;
};

export default function ForumDiscussion({
  forumId,
  userId,
  initialJoined
}: {
  forumId: string;
  userId: string;
  initialJoined: boolean;
}) {

  const [joined, setJoined] = useState(initialJoined);
  const [topic, setTopic] = useState('discussion');
  const [posts, setPosts] = useState<Post[]>([]);
  const [replyTarget, setReplyTarget] = useState<Post | null>(null);
  const [likes, setLikes] = useState<Record<string, {
    count: number;
    liked: boolean;
  }>>({});

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(
      () => setNow(Date.now()), 1000
    );

    return () => window.clearInterval(timer);
  }, []);

  function remainingSeconds(post: Post) {
    const end = new Date(post.created_at).getTime() + 30 * 60 * 1000;

    return Math.max(0, Math.ceil((end - now) / 1000));
  }

  function canEdit(post: Post) {
    return joined
      && post.author_id === userId
      && remainingSeconds(post) > 0;
  }

  function formatRemaining(post: Post) {
    const seconds = remainingSeconds(post);

    return Math.floor(seconds / 60)
      + ':'
      + String(seconds % 60).padStart(2, '0');
  }

  function cancelEdit() {
    setEditingId(null);
    setEditBody('');
  }


  const [language, setLanguage] = useState('fr');
  const [listening, setListening] = useState(false);
  const recognition = useRef<RecognitionSession | null>(null);

  const locale = LANGUAGES.find(
    item => item[0] === language
  )?.[2] || 'fr-FR';

  useEffect(() => {
    window.speechSynthesis?.getVoices();

    return () => {
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  function dictate() {

    if (!joined || recordingVoice) return;

    if (listening) {
      recognition.current?.stop();
      return;
    }

    const browser = window as unknown as {
      SpeechRecognition?: new () => RecognitionSession;
      webkitSpeechRecognition?: new () => RecognitionSession;
    };

    const Recognition = browser.SpeechRecognition
      || browser.webkitSpeechRecognition;

    if (!Recognition) {
      setMessage('Reconnaissance vocale indisponible.');
      return;
    }

    window.speechSynthesis?.cancel();

    const session = new Recognition();

    session.lang = locale;
    session.continuous = false;
    session.interimResults = false;

    session.onresult = event => {
      const text = Array.from(event.results)
        .map(item => item[0].transcript)
        .join(' ');

      setBody(old => (old + ' ' + text).trim().slice(0, 10000));

      setMessage('Vérifiez et corrigez votre transcription avant envoi.');
    };

    session.onend = () => setListening(false);

    session.onerror = () => {
      setListening(false);
      setMessage('Langue ou microphone indisponible.');
    };

    recognition.current = session;

    try {
      session.start();
      setListening(true);
      setMessage('Parlez maintenant...');
    } catch {
      setListening(false);
      setMessage('Impossible de démarrer le microphone.');
    }
  }


  const loadPosts = useCallback(async () => {

    const supabase = createClient();

    const { data, error } = await supabase
      .from('community_posts')
      .select('id, author_id, body, topic, created_at, edited_at, reply_to')
      .eq('community_id', forumId)
      .eq('topic', topic)
      .eq('hidden', false)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      setMessage('Impossible de charger les discussions.');
      return;
    }

    const ids = [...new Set(
      (data || []).map(post => post.author_id)
    )];

    const { data: authors } = ids.length
      ? await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', ids)
      : { data: [] };

    const names = new Map(
      (authors || []).map(author => [author.id, author.full_name])
    );

    setPosts((data || []).map(post => ({
      ...post,
      authorName: names.get(post.author_id)
    })));

    const postIds = (data || []).map(post => post.id);

    const counts = await Promise.all(postIds.map(async id => {

      const [countResult, mineResult] = await Promise.all([
        supabase
          .from('community_post_likes')
          .select('*', { count: 'exact', head: true })
          .eq('post_id', id),

        supabase
          .from('community_post_likes')
          .select('post_id')
          .eq('post_id', id)
          .eq('user_id', userId)
          .maybeSingle()
      ]);

      if (countResult.error || mineResult.error) {
        return null;
      }

      return [id, {
        count: countResult.count || 0,
        liked: Boolean(mineResult.data)
      }] as const;
    }));

    setLikes(Object.fromEntries(
      counts.filter(item => item !== null)
    ));


  }, [forumId, topic, userId]);

  useEffect(() => {

    if (!joined) {
      setPosts([]);
      return;
    }

    void loadPosts();

  }, [joined, loadPosts]);

  async function refreshPosts() {
    if (!joined || refreshing) return;

    setRefreshing(true);
    setMessage('');

    try {
      await loadPosts();
    } catch {
      setMessage('Impossible d’actualiser les messages.');
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (!joined) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadPosts();
      }
    }, 5000);

    return () => window.clearInterval(timer);
  }, [joined, loadPosts]);

  async function toggleMembership() {

    if (busy) return;

    setBusy(true);
    setMessage('');

    try {

      const supabase = createClient();

      const result = joined
        ? await supabase
            .from('community_members')
            .delete()
            .eq('community_id', forumId)
            .eq('user_id', userId)
        : await supabase
            .from('community_members')
            .insert({
              community_id: forumId,
              user_id: userId
            });

      if (result.error) throw result.error;

      setJoined(!joined);
      setReplyTarget(null);
      setLikes({});
      setMessage(joined
        ? 'Vous avez quitté la communauté.'
        : 'Bienvenue dans cette communauté !');

    } catch {
      setMessage('Action impossible. Veuillez réessayer.');
    } finally {
      setBusy(false);
    }
  }

  async function sendPost() {





    if (!joined || busy || listening || recordingVoice) return;
    if (!body.trim() && !files.length) return;

    try {
      files.forEach(file =>
        validateForumMedia(file, Boolean(replyTarget))
      );
    } catch (error) {
      setMessage(error instanceof Error
        ? error.message : 'Pièce jointe invalide.');
      return;
    }

    setBusy(true);
    setMessage('');

    let postCreated = false;
    let step = 'Création du message';

    try {
      const supabase = createClient();


      const { data: createdPost, error } = await supabase
        .from('community_posts')
        .insert({
          community_id: forumId,
          author_id: userId,
          body: body.trim() || (replyTarget ? 'Commentaire multimédia' : 'Publication multimédia'),
          topic,
          reply_to: replyTarget?.id || null
        })
        .select('id')
        .single();

      if (error) throw error;

      postCreated = true;
      const postId = createdPost.id;

      for (let i = 0; i < files.length; i++) {
        setMessage(
          `Envoi du fichier ${i + 1}/${files.length}...`
        );

        step = `Téléversement du fichier ${i + 1}`;
        await uploadForumMedia(
          files[i],
          userId,
          forumId,
          postId,
          i + 1,
          Boolean(replyTarget)
        );
      }

      setBody('');
      setFiles([]);
      setReplyTarget(null);
      setMessage('Publication envoyée.');
      await loadPosts();

    } catch (error) {

      console.warn('KONGO - Erreur envoi forum', error);

      const details =
        typeof error === 'object' &&
        error !== null &&
        'message' in error
          ? String(error.message)
          : String(error);



      if (postCreated) {
        setBody('');
        setFiles([]);
        setReplyTarget(null);
        setMessage(
          'Message publié, mais un ou plusieurs fichiers ' +
          'n’ont pas été envoyés. Détail : ' + details
        );
        await loadPosts();
      } else {
        setMessage('Envoi impossible : ' + details);
      }
    } finally {
      setBusy(false);
    }
  }

  function replyTo(post: Post) {

    if (!joined || busy || listening || recordingVoice) return;

    setFiles([]);
    setExpandedThreads(old => ({
      ...old,
      [post.id]: true
    }));
    setReplyTarget(post);

  }

  async function toggleLike(post: Post) {

    if (!joined || busy) return;

    const reaction = likes[post.id];

    if (!reaction) {
      setMessage('Appréciations indisponibles. Actualisez la page.');
      return;
    }

    const previous = reaction;
    setBusy(true);

    setLikes(old => ({
      ...old,
      [post.id]: {
        liked: !previous.liked,
        count: Math.max(0, previous.count + (previous.liked ? -1 : 1))
      }
    }));

    try {
      const supabase = createClient();

      const result = previous.liked
        ? await supabase
            .from('community_post_likes')
            .delete()
            .eq('post_id', post.id)
            .eq('user_id', userId)
        : await supabase
            .from('community_post_likes')
            .insert({
              post_id: post.id,
              user_id: userId
            });

      if (result.error) throw result.error;

      await loadPosts();

    } catch {
      setLikes(old => ({
        ...old,
        [post.id]: previous
      }));

      setMessage('Impossible de modifier votre appréciation.');
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(post: Post) {

    if (busy || !editBody.trim()) return;

    if (
      post.author_id !== userId ||
      !joined ||
      Date.now() >= new Date(post.created_at).getTime() + 30 * 60 * 1000
    ) {
      cancelEdit();
      setMessage('Le délai de modification de 30 minutes est expiré.');
      return;
    }

    setBusy(true);
    setMessage('');

    try {
      const supabase = createClient();

      const { data, error } = await supabase
        .from('community_posts')
        .update({ body: editBody.trim() })
        .eq('id', post.id)
        .eq('community_id', forumId)
        .eq('author_id', userId)
        .select('id')
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        cancelEdit();
        setMessage('Modification refusée ou délai expiré.');
        return;
      }

      cancelEdit();
      setMessage('Message modifié avec succès.');
      await loadPosts();

    } catch {
      setMessage('Modification impossible. Vérifiez le délai autorisé.');
    } finally {
      setBusy(false);
    }
  }

  async function deletePost(id: string) {

    if (busy || !window.confirm('Supprimer ce message ?')) {
      return;
    }

    setBusy(true);

    try {

      const supabase = createClient();

      const { error } = await supabase
        .from('community_posts')
        .delete()
        .eq('id', id)
        .eq('author_id', userId)
        .eq('community_id', forumId);

      if (error) throw error;

      await loadPosts();

    } catch {
      setMessage('Suppression impossible.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (replyTarget) {
      composerRef.current?.focus();
    }
  }, [replyTarget]);



  const [expandedThreads, setExpandedThreads] =
    useState<Record<string, boolean>>({});

  function toggleThread(id: string) {
    setExpandedThreads(old => ({
      ...old,
      [id]: !old[id]
    }));
  }

  function threadVisible(post: Post) {
    const visited = new Set<string>([post.id]);
    let parentId = post.reply_to;

    while (parentId) {
      if (visited.has(parentId)) return true;
      visited.add(parentId);

      const parent = posts.find(p => p.id === parentId);

      if (!parent) return true;
      if (!expandedThreads[parent.id]) return false;

      parentId = parent.reply_to;
    }

    return true;
  }

  function orderedThreads() {
    const result: { post: Post; depth: number }[] = [];
    const visited = new Set<string>();
    const ids = new Set(posts.map(p => p.id));

    function visit(post: Post, depth: number) {
      if (visited.has(post.id)) return;
      visited.add(post.id);
      result.push({ post, depth });

      posts
        .filter(p => p.reply_to === post.id)
        .sort((a, b) =>
          Date.parse(a.created_at) - Date.parse(b.created_at)
        )
        .forEach(child =>
          visit(child, Math.min(depth + 1, 2))
        );
    }

    posts
      .filter(p => !p.reply_to || !ids.has(p.reply_to))
      .forEach(post => visit(post, 0));

    posts.forEach(post => visit(post, 0));

    return result;
  }


  const [reactions, setReactions] = useState<
    Record<string, {
      counts: Record<string, number>;
      mine: string | null;
    }>
  >({});

  const [reactionMenu, setReactionMenu] =
    useState<string | null>(null);

  const reactionOptions = [
    ['like', '👍', 'J’aime'],
    ['dislike', '👎', 'Je n’aime pas'],
    ['love', '❤️', 'J’adore'],
    ['laugh', '😂', 'Haha'],
    ['wow', '😮', 'Surprise'],
    ['sad', '😢', 'Triste'],
    ['angry', '😡', 'En colère'],
    ['clap', '👏', 'Bravo']
  ] as const;

  const loadReactions = useCallback(async () => {
    if (!posts.length) {
      setReactions({});
      return;
    }

    const client = createClient();

    const entries = await Promise.all(posts.map(async post => {
      const results = await Promise.all(
        ['like', 'dislike', 'love', 'laugh',
         'wow', 'sad', 'angry', 'clap'].map(async type => {
          const { count, error } = await client
            .from('community_post_likes')
            .select('post_id', { count: 'exact', head: true })
            .eq('post_id', post.id)
            .eq('reaction', type);

          if (error) throw error;

          return [type, count || 0] as const;
        })
      );

      const { data, error } = await client
        .from('community_post_likes')
        .select('reaction')
        .eq('post_id', post.id)
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;

      return [post.id, {
        counts: Object.fromEntries(results),
        mine: data?.reaction || null
      }] as const;
    }));

    setReactions(Object.fromEntries(entries));
  }, [posts, userId]);

  useEffect(() => {
    if (joined) {
      void loadReactions().catch(() =>
        setMessage('Réactions indisponibles.')
      );
    }
  }, [joined, loadReactions]);

  async function chooseReaction(post: Post, type: string) {
    if (busy || !joined || !reactions[post.id]) return;

    setBusy(true);
    setReactionMenu(null);

    try {
      const client = createClient();
      const previous = reactions[post.id].mine;


      const result = previous === type
        ? await client
            .from('community_post_likes')
            .delete()
            .eq('post_id', post.id)
            .eq('user_id', userId)
        : previous
          ? await client
              .from('community_post_likes')
              .update({ reaction: type })
              .eq('post_id', post.id)
              .eq('user_id', userId)
          : await client
              .from('community_post_likes')
              .insert({
                post_id: post.id,
                user_id: userId,
                reaction: type
              });

      if (result.error) throw result.error;

    } catch {
      setMessage('Impossible de modifier la réaction.');
    } finally {
      try {
        await loadReactions();
      } catch {
        setMessage('Impossible d’actualiser les réactions.');
      }
      setBusy(false);
    }
  }

  function countComments(id: string) {
    const visited = new Set<string>([id]);

    function visit(parent: string): number {
      let total = 0;

      for (const post of posts) {
        if (post.reply_to !== parent ||
            visited.has(post.id)) continue;

        visited.add(post.id);
        total += 1 + visit(post.id);
      }

      return total;
    }

    return visit(id);
  }

  function renderReactions(post: Post) {
    const state = reactions[post.id];
    const counts = state?.counts || {};

    const selected = reactionOptions.find(
      option => option[0] === state?.mine
    );

    return (
      <div className="relative flex flex-wrap items-center gap-2">

        <button
          type="button"
          disabled={busy || !state}
          onClick={() => chooseReaction(post, state?.mine || 'like')}
          className="text-sm text-[#e5bb64]"
        >
          {selected?.[1] || '👍'} {selected?.[2] || 'J’aime'}
        </button>

        <button
          type="button"
          disabled={busy || !state}
          aria-label="Choisir une réaction"
          aria-expanded={reactionMenu === post.id}
          onClick={() => setReactionMenu(
            reactionMenu === post.id ? null : post.id
          )}
          className="rounded-lg bg-[#071426] px-2 py-1"
        >
          😊
        </button>

        {reactionOptions
          .filter(([type]) => (counts[type] || 0) > 0)
          .map(([type, emoji]) => (
            <span key={type} className="text-xs text-slate-300">
              {emoji} {counts[type]}
            </span>
          ))}

        {reactionMenu === post.id && (
          <div className="w-full rounded-xl border border-white/10 bg-[#071426] p-2">
            {reactionOptions.map(([type, emoji, label]) => (
              <button
                key={type}
                type="button"
                disabled={busy}
                aria-label={label}
                title={label}
                onClick={() => chooseReaction(post, type)}
                className="rounded-lg p-2 text-xl hover:bg-white/10"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }


  const [reportTarget, setReportTarget] =
    useState<Post | null>(null);

  const [reportReason, setReportReason] = useState('');

  async function submitReport() {
    if (!reportTarget || busy ||
        reportReason.trim().length < 5) return;

    setBusy(true);

    try {
      const client = createClient();

      const { error } = await client
        .from('reports')
        .insert({
          reporter_id: userId,
          target_type: 'community_post',
          target_id: reportTarget.id,
          reason: reportReason.trim()
        });

      if (error) throw error;

      setReportTarget(null);
      setReportReason('');
      setMessage('Signalement transmis à la modération.');

    } catch {
      setMessage('Impossible de transmettre le signalement.');
    } finally {
      setBusy(false);
    }
  }

  function renderReport(post: Post) {
    return (
      <details className="relative">
        <summary
          aria-label="Options"
          className="cursor-pointer list-none px-3 text-xl text-[#e5bb64]"
        >
          ⋯
        </summary>

        <div className="rounded-xl bg-[#071426] p-3 space-y-2">

          {post.author_id === userId && canEdit(post) && (
            <button type="button"
              disabled={busy}
              className="block text-[#e5bb64]"
              onClick={() => {
                setEditingId(post.id);
                setEditBody(post.body);
              }}>
              Modifier
            </button>
          )}

          {post.author_id === userId && (
            <button type="button"
              disabled={busy}
              className="block text-red-400"
              onClick={() => deletePost(post.id)}>
              Supprimer
            </button>
          )}

          <button type="button"
            disabled={busy}
            className="block text-[#e5bb64]"
            onClick={() => {
              setReportTarget(post);
              setReportReason('');
            }}>
            Signaler
          </button>
        </div>
      </details>
    );
  }

  function renderComposer() {
    return (
<div className="rounded-2xl border border-white/10 bg-[#10243c] p-4">

            {!replyTarget && (<label className="mb-3 flex items-center gap-3">
              <Languages size={22} className="text-[#e5bb64]" />

              <select
                aria-label="Langue de dictée et lecture"
                value={language}
                disabled={listening || busy}
                onChange={e => setLanguage(e.target.value)}
                className="w-full rounded-xl bg-[#071426] p-3 text-white"
              >
                {LANGUAGES.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>)}

            {replyTarget && (
              <div className="mb-3 flex items-start gap-3 rounded-xl border-l-4 border-[#e5bb64] bg-[#071426] p-3">

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#e5bb64]">
                    Réponse à {replyTarget.authorName || 'un membre'}
                  </p>

                  <p className="mt-1 line-clamp-2 text-sm text-slate-400">
                    {replyTarget.body}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy || listening || recordingVoice}
                  aria-label="Annuler la réponse"
                  onClick={() => {
                    setReplyTarget(null);
                    setBody('');
                    setFiles([]);
                  }}
                  className="text-slate-300"
                >
                  <X size={20} />
                </button>

              </div>
            )}

            <textarea
              ref={composerRef}
              value={body}
              onChange={e => setBody(e.target.value)}
              disabled={busy}
              rows={replyTarget ? 1 : 2}
              maxLength={10000}
              spellCheck={true}
              placeholder={replyTarget
                ? "Écrire un commentaire..."
                : "Partagez votre expérience ou posez une question..."}
              className="w-full rounded-xl bg-[#071426] p-4 text-white"
            />

            <MediaAttachments
              files={files}
              onChange={setFiles}
              isReply={Boolean(replyTarget)}
              recording={recordingVoice}
              onRecordingChange={setRecordingVoice}
              disabled={busy || listening}
              onError={setMessage}
            />

            <div className="mt-2 flex flex-wrap items-center justify-end gap-2">

              <EmojiPicker
                disabled={busy || listening || recordingVoice}
                onSelect={emoji => {
                  setBody(old => (old + emoji).slice(0, 10000));
                  composerRef.current?.focus();
                }}
              />

              <button
                type="button"
                aria-label="Écouter mon texte"
                disabled={!body.trim() || listening}
                onClick={() => speakText(body, locale, 1, setMessage)}
                className="p-2 text-[#e5bb64] disabled:opacity-40"
              >
                <Volume2 size={24} />
              </button>

              <button
                type="button"
                aria-label={listening ? 'Arrêter la dictée' : 'Dicter'}
                disabled={busy || recordingVoice}
                onClick={dictate}
                className="p-2 text-[#e5bb64]"
              >
                {listening ? <Square size={24} /> : <Mic size={24} />}
              </button>

              <button
                type="button"
                disabled={busy || listening || recordingVoice || (!body.trim() && !files.length)}
                aria-label="Envoyer le message"
                onClick={sendPost}
                className="flex items-center gap-2 rounded-xl bg-[#e5bb64] px-4 py-3 font-bold text-[#071426] disabled:opacity-40"
              >
                <Send size={20} />
                {!replyTarget && "Envoyer"}
              </button>

            </div>

          </div>
    );
  }

  return (
    <div className="space-y-5">

      <button
        type="button"
        disabled={busy || listening || recordingVoice}
        onClick={toggleMembership}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5bb64] p-4 font-bold text-[#071426] disabled:opacity-50"
      >
        <Users size={21} />
        {joined ? 'Quitter le forum' : 'Rejoindre le forum'}
      </button>

      {message && (
        <p role="status"
          className="rounded-lg bg-[#10243c] p-3 text-[#e5bb64]">
          {message}
        </p>
      )}

      {joined && (
        <>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">

            {TOPICS.map(([code, label]) => (
              <button
                type="button"
                key={code}
                disabled={busy || listening || recordingVoice}
                onClick={() => {
                  setPosts([]);
                  setLikes({});
                  setReplyTarget(null);
                  cancelEdit();
                  setTopic(code);
                }}
                className={`rounded-xl p-3 text-sm font-semibold ${
                  topic === code
                    ? 'bg-[#e5bb64] text-[#071426]'
                    : 'bg-[#10243c] text-white'
                }`}
              >
                {label}
              </button>
            ))}

          </div>

          {!replyTarget && renderComposer()}

          <div className="flex items-center justify-between">

            <h2 className="font-bold">Messages récents</h2>

            <button
              type="button"
              onClick={refreshPosts}
              disabled={refreshing}
              className="flex items-center gap-2 text-sm text-[#e5bb64]"
            >
              <RefreshCw
                size={18}
                className={refreshing ? 'animate-spin' : ''}
              />
              {refreshing ? 'Actualisation...' : 'Actualiser'}
            </button>

          </div>

          {orderedThreads().filter(({ post }) => threadVisible(post)).map(({ post, depth }) => (

            <article key={post.id}
              style={{ marginLeft: depth * 12 }}
              className="rounded-2xl border border-white/10 bg-[#10243c] p-4">

              <div className="flex items-center justify-between gap-3">

                <div>
                  <h3 className="font-bold text-[#e5bb64]">
                    {post.authorName || 'Membre KONGO CONNECT'}
                  </h3>

                  <p className="text-xs text-slate-400">
                    {new Date(post.created_at).toLocaleString('fr-FR')}
                    {post.edited_at && ' · Modifié'}
                  </p>
                </div>

                {post.author_id === userId && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label="Supprimer mon message"
                    onClick={() => deletePost(post.id)}
                    className="text-red-400"
                  >
                    <Trash2 size={18} />
                  </button>
                )}

              </div>

              {post.reply_to && (
                <div className="mt-4 rounded-lg border-l-4 border-[#e5bb64] bg-[#071426] p-3">
                  <p className="text-xs text-[#e5bb64]">
                    En réponse à {
                      posts.find(item => item.id === post.reply_to)?.authorName
                        || 'un autre message'
                    }
                  </p>

                  <p className="mt-1 line-clamp-2 text-sm text-slate-400">
                    {posts.find(item => item.id === post.reply_to)?.body
                      || 'Message original non chargé'}
                  </p>
                </div>
              )}

              {editingId === post.id && canEdit(post) ? (

                <div className="mt-4 space-y-3">

                  <textarea
                    value={editBody}
                    onChange={e => setEditBody(e.target.value)}
                    rows={4}
                    maxLength={10000}
                    spellCheck={true}
                    disabled={busy}
                    className="w-full rounded-xl border border-[#e5bb64]/40 bg-[#071426] p-3 text-white"
                  />

                  <div className="flex flex-wrap gap-3">

                    <button
                      type="button"
                      disabled={busy || !editBody.trim()}
                      onClick={() => saveEdit(post)}
                      className="flex items-center gap-2 rounded-lg bg-[#e5bb64] px-4 py-2 font-bold text-[#071426] disabled:opacity-40"
                    >
                      <Check size={18} />
                      Enregistrer
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={cancelEdit}
                      className="flex items-center gap-2 rounded-lg bg-[#071426] px-4 py-2 text-white"
                    >
                      <X size={18} />
                      Annuler
                    </button>

                  </div>
                </div>

              ) : (

                <p className="mt-4 whitespace-pre-wrap break-words text-white">
                  {post.body}
                </p>

              )}

              <ForumMediaView postId={post.id} />

        {reportTarget?.id === post.id && (
          <div className="mt-3 space-y-3 rounded-xl bg-[#071426] p-4">

            <h3 className="font-bold text-[#e5bb64]">
              Signaler ce contenu
            </h3>

            <textarea
              value={reportReason}
              onChange={e => setReportReason(e.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Plagiat, fraude, harcèlement ou autre motif..."
              className="w-full rounded-lg bg-[#10243c] p-3 text-white"
            />

            <div className="flex gap-3">
              <button type="button"
                disabled={busy || reportReason.trim().length < 5}
                onClick={submitReport}
                className="rounded-lg bg-[#e5bb64] px-3 py-2 text-[#071426] disabled:opacity-40">
                Envoyer
              </button>

              <button type="button"
                disabled={busy}
                onClick={() => setReportTarget(null)}>
                Annuler
              </button>
            </div>
          </div>
        )}

              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-white/10 pt-2">

                {renderReactions(post)}
{renderReport(post)}

                <button
                  type="button"
                  disabled={busy || listening || recordingVoice}
                  onClick={() => replyTo(post)}
                  className="flex items-center gap-2 text-sm text-[#e5bb64]"
                >
                  <Reply size={18} />
                  {post.reply_to ? 'Répondre' : 'Commenter'}
                  ({countComments(post.id)})
                </button>

                {canEdit(post) && editingId !== post.id && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setEditingId(post.id);
                      setEditBody(post.body);
                    }}
                    className="flex items-center gap-2 text-sm text-[#e5bb64]"
                  >
                    <Pencil size={17} />
                    Modifier
                  </button>
                )}

                <button
                  type="button"
                  disabled={listening}
                  onClick={() => speakText(post.body, locale, 1, setMessage)}
                  className="flex items-center gap-2 text-sm text-[#e5bb64]"
                >
                  <Volume2 size={18} />
                  Écouter
                </button>

                {/* EMOJIS_ACTION_POST */}
                <EmojiPicker
                  disabled={busy || listening || recordingVoice}
                  onSelect={emoji => {
                    if (replyTarget?.id !== post.id) {
                      replyTo(post);
                      setBody(emoji);
                    } else {
                      setBody(old =>
                        (old + emoji).slice(0, 10000)
                      );
                    }
                  }}
                />


              </div>






              {countComments(post.id) > 0 && (
                <button
                  type="button"
                  aria-expanded={Boolean(expandedThreads[post.id])}
                  disabled={busy || recordingVoice || Boolean(replyTarget)}
                  onClick={() => toggleThread(post.id)}
                  className="mt-3 w-full rounded-lg bg-[#071426] px-3 py-2 text-left text-sm text-[#e5bb64]"
                >
                  {expandedThreads[post.id]
                    ? 'Masquer les réponses'
                    : `Voir les ${countComments(post.id)} commentaires et réponses`}
                </button>
              )}

              {replyTarget?.id === post.id && (
                <div className="mt-3">
                  {renderComposer()}
                </div>
              )}

            </article>

          ))}

          {!posts.length && (
            <p className="py-6 text-center text-slate-400">
              Aucun message dans cette rubrique.
            </p>
          )}

        </>
      )}

      {!joined && (
        <p className="py-6 text-center text-slate-400">
          Rejoignez ce forum pour lire et participer aux discussions.
        </p>
      )}

    </div>
  );
}
