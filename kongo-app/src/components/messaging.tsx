'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { createClient } from '@/lib/supabase';
import CallControls from '@/components/call-controls';
import { Search, Send, Users, MessageCircle } from 'lucide-react';

type Member = {
  id: string;
  full_name: string;
};

type Conversation = {
  id: string;
  title: string;
  is_group: boolean;
};

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export default function Messaging({ userId }: { userId: string }) {
  const [supabase] = useState(() => createClient());
  const [members, setMembers] = useState<Member[]>([]);
  const [selected, setSelected] = useState<Member[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [active, setActive] = useState('');
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const lock = useRef(false);

  const loadConversations = useCallback(async () => {
    const { data, error } = await supabase
      .from('conversations')
      .select('id,title,is_group')
      .order('created_at', { ascending: false });

    if (error) {
      setStatus(error.message);
      return;
    }

    const rows = data || [];
    setConversations(rows);
    setActive(old =>
      rows.some(c => c.id === old) ? old : rows[0]?.id || ''
    );
  }, [supabase]);

  useEffect(() => {
    void loadConversations();
    const timer = setInterval(loadConversations, 10000);
    return () => clearInterval(timer);
  }, [loadConversations]);

  useEffect(() => {
    let alive = true;

    const timer = setTimeout(async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id,full_name')
        .eq('directory_visible', true)
        .neq('id', userId)
        .ilike('full_name', `%${query.trim()}%`)
        .order('full_name')
        .limit(50);

      if (!alive) return;
      if (error) setStatus(error.message);
      else setMembers(data || []);
    }, 300);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, supabase, userId]);

  useEffect(() => {
    if (!active) return;
    let alive = true;

    async function refresh() {
      const { data, error } = await supabase
        .from('messages')
        .select('id,conversation_id,sender_id,body,created_at')
        .eq('conversation_id', active)
        .order('created_at', { ascending: false })
        .limit(100);

      if (!alive) return;
      if (error) {
        setStatus(error.message);
        return;
      }

      const rows: Message[] = (data || []).reverse();
      setMessages(rows);

      const ids = [...new Set(rows.map(m => m.sender_id))];

      if (ids.length) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id,full_name')
          .in('id', ids);

        if (alive) {
          setNames(Object.fromEntries(
            (profiles || []).map(p => [p.id, p.full_name])
          ));
        }
      }
    }

    void refresh();
    const timer = setInterval(refresh, 4000);

    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [active, supabase]);

  async function startConversation() {
    if (lock.current || !selected.length) return;

    lock.current = true;
    setBusy(true);
    setStatus('');

    try {
      const { data, error } = await supabase.rpc(
        'start_conversation',
        {
          participant_ids: selected.map(m => m.id),
          conversation_title:
            title.trim() || selected.map(m => m.full_name || 'Membre').join(', ').slice(0, 160)
        }
      );

      if (error) throw error;

      await loadConversations();
      setActive(String(data));
      setSelected([]);
      setTitle('');
      setBody('');
    } catch (error) {
      setStatus((error as { message?: string }).message || 'Création impossible.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function sendMessage() {
    const content = body.trim();

    if (!active || !content || lock.current) return;

    lock.current = true;
    setBusy(true);
    setStatus('');

    try {
      const { data, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: active,
          sender_id: userId,
          body: content
        })
        .select('id,conversation_id,sender_id,body,created_at')
        .single();

      if (error) throw error;

      setMessages(old =>
        old.some(m => m.id === data.id) ? old : [...old, data]
      );
      setBody('');
    } catch (error) {
      setStatus((error as { message?: string }).message || 'Envoi impossible.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <CallControls
        userId={userId}
        conversationId={active}
        isGroup={Boolean(conversations.find(c=>c.id===active)?.is_group)}
      />
      {status && (
        <p role="status" className="text-sm text-[#e5bb64]">
          {status}
        </p>
      )}

      <section className="rounded-2xl bg-[#10243c] p-4">
        <h2 className="mb-3 font-bold text-[#e5bb64]">
          Nouvelle conversation
        </h2>

        <div className="flex items-center gap-2 rounded-xl bg-[#071426] p-3">
          <Search size={20} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Rechercher un membre..."
            className="w-full bg-transparent outline-none"
          />
        </div>

        <div className="my-3 max-h-48 space-y-2 overflow-y-auto">
          {members.map(member => (
            <label key={member.id} className="flex items-center gap-3 p-2">
              <input
                type="checkbox"
                checked={selected.some(m => m.id === member.id)}
                disabled={busy || (selected.length >= 49 && !selected.some(m => m.id === member.id))}
                onChange={e => setSelected(old =>
                  e.target.checked
                    ? [...old, member]
                    : old.filter(m => m.id !== member.id)
                )}
              />
              {member.full_name || 'Membre KONGO CONNECT'}
            </label>
          ))}

          {!members.length && (
            <p className="text-sm text-slate-400">
              Aucun membre visible trouvé.
            </p>
          )}
        </div>

        <p className="mb-2 text-sm text-slate-400">
          {selected.length} participant(s) sélectionné(s)
        </p>

        {selected.length > 1 && (
          <input
            value={title}
            maxLength={160}
            onChange={e => setTitle(e.target.value)}
            placeholder="Nom du groupe"
            className="mb-3 w-full rounded-xl bg-[#071426] p-3"
          />
        )}

        <button
          type="button"
          disabled={busy || !selected.length}
          onClick={startConversation}
          className="flex items-center gap-2 rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426] disabled:opacity-40"
        >
          {selected.length > 1 ? <Users size={20}/> : <MessageCircle size={20}/>}
          {selected.length > 1 ? 'Créer le groupe' : 'Message privé'}
        </button>
      </section>

      <div className="grid gap-4 md:grid-cols-[280px_1fr]">
        <aside className="space-y-2 rounded-2xl bg-[#10243c] p-4">
          <h2 className="font-bold text-[#e5bb64]">Conversations</h2>

          {conversations.map(c => (
            <button
              key={c.id}
              type="button"
              disabled={busy}
              onClick={() => {
                setActive(c.id);
                setBody('');
                setStatus('');
              }}
              className={`w-full rounded-xl p-3 text-left ${
                active === c.id
                  ? 'bg-[#e5bb64] text-[#071426]'
                  : 'bg-[#071426]'
              }`}
            >
              {c.title || (c.is_group ? 'Groupe' : 'Conversation privée')}
            </button>
          ))}

          {!conversations.length && (
            <p className="text-sm text-slate-400">Aucune conversation.</p>
          )}
        </aside>

        <section className="rounded-2xl bg-[#10243c] p-4">
          {active ? (
            <>
              <h2 className="mb-3 font-bold text-[#e5bb64]">
                {conversations.find(c => c.id === active)?.title || 'Discussion'}
              </h2>

              <div className="min-h-64 max-h-[450px] space-y-3 overflow-y-auto">
                {messages.filter(m => m.conversation_id === active).map(m => (
                  <div key={m.id} className={`flex ${
                    m.sender_id === userId ? 'justify-end' : 'justify-start'
                  }`}>
                    <div className={`max-w-[85%] rounded-2xl p-3 ${
                      m.sender_id === userId
                        ? 'bg-[#e5bb64] text-[#071426]'
                        : 'bg-[#071426]'
                    }`}>
                      <p className="text-xs font-bold">
                        {m.sender_id === userId ? 'Vous' : names[m.sender_id] || 'Membre'}
                      </p>
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <p className="mt-1 text-xs opacity-70">
                        {new Date(m.created_at).toLocaleString('fr-FR')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-end gap-2">
                <textarea
                  value={body}
                  maxLength={10000}
                  disabled={busy}
                  onChange={e => setBody(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (!e.repeat) void sendMessage();
                    }
                  }}
                  placeholder="Écrire un message..."
                  rows={2}
                  className="w-full rounded-xl bg-[#071426] p-3"
                />
                <button
                  type="button"
                  aria-label="Envoyer"
                  disabled={busy || !body.trim()}
                  onClick={sendMessage}
                  className="rounded-xl bg-[#e5bb64] p-4 text-[#071426] disabled:opacity-40"
                >
                  <Send size={22}/>
                </button>
              </div>
            </>
          ) : (
            <p className="py-16 text-center text-slate-400">
              Sélectionnez ou créez une conversation.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
