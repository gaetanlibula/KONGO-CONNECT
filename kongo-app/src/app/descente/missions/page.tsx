import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import DescentMissions from '@/components/descent-missions';

async function Content() {
  await connection();

  const user = await requireUser();
  const supabase = await createClient();

  const { data: role } = await supabase
    .from('account_roles')
    .select('role')
    .eq('user_id', user.id)
    .in('role', ['principal_admin', 'admin'])
    .limit(1)
    .maybeSingle();

  const admin = Boolean(role);

  const [missions, requests, experts, members, reports, evidence] =
    await Promise.all([
      supabase.from('descent_missions')
        .select('id,request_id,requester_id,expert_id,status,mode')
        .order('created_at', { ascending: false }),

      supabase.from('descent_requests')
        .select('id,requester_id,subject,location,details,status'),

      supabase.from('descent_experts')
        .select('user_id,expertise,active'),

      admin
        ? supabase.from('profiles').select('id,full_name').limit(100)
        : Promise.resolve({ data: [], error: null }),

      supabase.from('descent_mission_reports')
        .select('mission_id,report_text'),

      supabase.from('descent_mission_files')
        .select('id,mission_id,file_name,object_path')
    ]);

  const files = await Promise.all(
    (evidence.data || []).map(async file => {
      const { data } = await supabase.storage
        .from('kc-descent-evidence')
        .createSignedUrl(file.object_path, 900);

      return { ...file, url: data?.signedUrl };
    })
  );

  const error = missions.error || requests.error || experts.error ||
    members.error || reports.error || evidence.error;

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <SocialNavigation />

      <div className="mx-auto max-w-5xl space-y-5 p-5">
        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO DESCENTE — Suivi des missions
        </h1>

        {error ? (
          <p>Chargement des missions impossible.</p>
        ) : (
          <DescentMissions
            userId={user.id}
            admin={admin}
            missions={missions.data || []}
            requests={requests.data || []}
            experts={experts.data || []}
            members={members.data || []}
            reports={reports.data || []}
            evidence={files}
          />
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
