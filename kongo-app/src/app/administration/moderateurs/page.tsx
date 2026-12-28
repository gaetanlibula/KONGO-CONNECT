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

async function manageModerator(formData: FormData) {
  'use server';

  const { user, supabase } = await principalClient();
  const target = String(formData.get('target') || '');
  const operation = String(formData.get('operation') || '');
  const country = String(formData.get('country') || '').trim().toUpperCase();

  if (!target || target === user.id ||
      formData.get('confirm') !== 'on' ||
      !['appoint','revoke'].includes(operation)) {
    throw new Error('Décision invalide ou non confirmée.');
  }

  if (operation === 'appoint' && !/^[A-Z]{2}$/.test(country)) {
    throw new Error('Code pays invalide.');
  }

  const { error } = await supabase.rpc('manage_moderator_role', {
    target_user_id: target,
    operation,
    country_code: operation === 'appoint' ? country : null
  });

  if (error) throw new Error('Opération impossible.');

  revalidatePath('/administration/moderateurs');
}

async function Content() {
  await connection();
  const { user, supabase } = await principalClient();

  const [profiles, roles] = await Promise.all([
    supabase.from('profiles').select('id,full_name,country_code').order('full_name').limit(100),
    supabase.from('account_roles').select('user_id,role,country_scope')
  ]);

  const currentRoles = new Map(
    (roles.data || []).map(r => [r.user_id, r])
  );

  return (
    <main className="min-h-screen bg-[#071426] p-5 text-white">
      <div className="mx-auto max-w-5xl space-y-4">
        <h1 className="text-2xl font-bold text-[#e5bb64]">
          Modérateurs par pays
        </h1>

        <Link href="/administration/roles" className="text-[#e5bb64]">
          Gestion des administrateurs
        </Link>

        {(profiles.error || roles.error) && <p>Chargement impossible.</p>}

        {!profiles.error && !roles.error &&
          (profiles.data || []).filter(p => p.id !== user.id).map(p => {
            const role = currentRoles.get(p.id);

            return (
              <form key={p.id} action={manageModerator}
                className="space-y-3 rounded-2xl bg-[#10243c] p-5">

                <input type="hidden" name="target" value={p.id}/>

                <h2 className="font-bold">{p.full_name || 'Membre'}</h2>
                <p>Rôle : {role?.role || 'Membre'}</p>

                {role?.role === 'moderator' && (
                  <p>Pays attribué : {role.country_scope}</p>
                )}

                {!role && (
                  <input
                    name="country"
                    maxLength={2}
                    required
                    pattern="[A-Za-z]{2}"
                    defaultValue={p.country_code || ''}
                    placeholder="Code pays : CD, CG, AO..."
                    className="w-full rounded-xl bg-[#071426] p-3"
                  />
                )}

                {(!role || role.role === 'moderator') && (
                  <>
                    <label className="flex items-center gap-2">
                      <input name="confirm" type="checkbox" required/>
                      Je confirme cette décision
                    </label>

                    <button
                      name="operation"
                      value={role ? 'revoke' : 'appoint'}
                      className="rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426]">
                      {role ? 'Révoquer le modérateur' : 'Nommer modérateur'}
                    </button>
                  </>
                )}
              </form>
            );
          })}

        {profiles.data?.length === 1 && (
          <p>Aucun autre membre disponible.</p>
        )}
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <Content />
    </Suspense>
  );
}
