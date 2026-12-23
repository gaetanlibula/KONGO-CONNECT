import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import { ArrowLeft, MessagesSquare } from 'lucide-react';
import Link from 'next/link';
import ForumDiscussion from '@/components/forum-discussion';

async function ForumContent({
  params
}: {
  params: Promise<{ id: string }>;
}) {

  await connection();

  const { id } = await params;

  const user = await requireUser();
  const supabase = await createClient();

  const { data: forum, error } = await supabase
    .from('communities')
    .select('id, name, description')
    .eq('id', id)
    .eq('hidden', false)
    .maybeSingle();

  const { data: membership, error: membershipError } = await supabase
    .from('community_members')
    .select('community_id')
    .eq('community_id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  return (
    <main className="min-h-screen bg-[#071426] p-4 text-white">

      <div className="mx-auto max-w-3xl">

        <Link href="/forums"
          className="mb-6 flex items-center gap-2 text-[#e5bb64]">
          <ArrowLeft size={20} />
          Retour aux forums
        </Link>

        {error || membershipError || !forum ? (

          <p role="alert" className="text-red-400">
            Forum indisponible.
          </p>

        ) : (

          <>

            <div className="mb-6 rounded-2xl border border-white/10 bg-[#10243c] p-6">

              <MessagesSquare size={35}
                className="mb-3 text-[#e5bb64]" />

              <h1 className="text-2xl font-bold">
                {forum.name}
              </h1>

              <p className="mt-3 text-slate-300">
                {forum.description}
              </p>

            </div>

            <ForumDiscussion
              forumId={forum.id}
              userId={user.id}
              initialJoined={Boolean(membership)}
            />

          </>

        )}

      </div>

    </main>
  );
}

export default function ForumPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p>Chargement du forum...</p>}>
      <ForumContent params={params} />
    </Suspense>
  );
}
