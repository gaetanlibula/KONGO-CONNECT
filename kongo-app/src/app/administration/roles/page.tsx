import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireUser, createClient } from '@/lib/auth-server';
import Link from 'next/link';

async function principalClient() {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('account_roles')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || data?.role !== 'principal_admin') notFound();

  return { user, supabase };
}

async function changeRole(formData: FormData) {
  'use server';

  const { supabase, user } = await principalClient();

  const target = String(formData.get('target') || '');
  const operation = String(formData.get('operation') || '');

  if (!target || target === user.id ||
      !['appoint','revoke'].includes(operation) ||
      formData.get('confirm') !== 'on') {
    throw new Error('Opération non confirmée ou invalide.');
  }

  const { error } = await supabase.rpc('manage_admin_role', {
    target_user_id: target,
    operation
  });

  if (error) throw new Error('Modification du rôle impossible.');

  revalidatePath('/administration/roles');
}

async function RolesContent() {
  await connection();

  const { user, supabase } = await principalClient();

  const [profiles, roles, audit] = await Promise.all([
    supabase.from('profiles').select('id,full_name').order('full_name').limit(100),
    supabase.from('account_roles').select('user_id,role'),
    supabase.from('admin_role_audit')
      .select('id,actor_id,target_id,action,created_at')
      .order('created_at', { ascending: false })
      .limit(50)
  ]);

  const currentRoles = new Map(
    (roles.data || []).map(r => [r.user_id, r.role])
  );

  const names = new Map(
    (profiles.data || []).map(p => [p.id, p.full_name])
  );

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <div className="mx-auto max-w-5xl space-y-5 p-5">

        <header className="rounded-2xl bg-[#10243c] p-6">
          <h1 className="text-2xl font-bold text-[#e5bb64]">
            Administration principale
          </h1>
          <p className="mt-2">{names.get(user.id) || 'Administrateur principal'}</p>
          <p className="text-[#e5bb64]">Administrateur principal unique</p>
        </header>

        <Link href="/administration" className="text-[#e5bb64]">
          Tableau de bord administratif
        </Link>

        <section className="space-y-4 rounded-2xl bg-[#10243c] p-5">
          <h2 className="font-bold text-[#e5bb64]">
            Nomination et révocation
          </h2>

          {(profiles.error || roles.error) && (
            <p role="alert">Chargement impossible.</p>
          )}

          {!profiles.error && !roles.error &&
            (profiles.data || []).filter(p => p.id !== user.id).map(profile => {
              const role = currentRoles.get(profile.id);

              return (
                <form key={profile.id} action={changeRole}
                  className="space-y-3 rounded-xl bg-[#071426] p-4">

                  <input type="hidden" name="target" value={profile.id}/>

                  <h3 className="font-bold">
                    {profile.full_name || 'Membre'}
                  </h3>

                  <p className="text-sm text-slate-400">
                    Rôle actuel : {role || 'Membre'}
                  </p>

                  {(!role || role === 'admin') && (
                    <>
                      <label className="flex items-center gap-2 text-sm">
                        <input name="confirm" type="checkbox" required/>
                        Je confirme cette décision
                      </label>

                      <button
                        name="operation"
                        value={role === 'admin' ? 'revoke' : 'appoint'}
                        className={`rounded-xl p-3 font-bold ${
                          role === 'admin'
                            ? 'bg-red-700 text-white'
                            : 'bg-[#e5bb64] text-[#071426]'
                        }`}>
                        {role === 'admin'
                          ? 'Révoquer comme administrateur'
                          : 'Nommer administrateur'}
                      </button>
                    </>
                  )}
                </form>
              );
            })}

          {profiles.data?.length === 1 && (
            <p className="text-slate-400">
              Aucun autre membre disponible.
            </p>
          )}
        </section>

        <section className="rounded-2xl bg-[#10243c] p-5">
          <h2 className="mb-4 font-bold text-[#e5bb64]">
            Registre des décisions
          </h2>

          {audit.error && <p>Chargement impossible.</p>}

          {!audit.error && !audit.data?.length && (
            <p>Aucune nomination ou révocation enregistrée.</p>
          )}

          {(audit.data || []).map(entry => (
            <div key={entry.id}
              className="mb-2 rounded-xl bg-[#071426] p-3">

              <p className="font-bold text-[#e5bb64]">
                {entry.action.includes('appointed') ? 'Nomination' : 'Révocation'}
              </p>

              <p>{names.get(entry.target_id) || 'Compte non affiché'}</p>

              <p className="text-sm text-slate-400">
                {new Date(entry.created_at).toLocaleString('fr-FR')}
              </p>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <RolesContent />
    </Suspense>
  );
}
