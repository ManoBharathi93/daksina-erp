import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeading, WorkflowSteps } from '@/components/workspace/WorkspaceUI';
import { AuthService } from '@/services/auth';
import { guidesForRole } from '@/services/portal-guides';

export default async function GuidePage() {
  const session = await AuthService.getSession();
  if (!session) redirect('/login');
  const guides = guidesForRole(session.role);
  return <AppShell>
    <PageHeading eyebrow={session.role === 'owner_admin' ? 'All role guides' : 'Your role guide'} title="How to use Daksina TechnoFab Portal" description={session.role === 'owner_admin' ? 'All guides in one place. Help each team member and customer get started.' : 'Guidance for the tasks available to your account.'} />
    <div className="grid gap-5 xl:grid-cols-2">{guides.map(guide => <section key={guide.id} className="workspace-panel p-6">
      <p className="workspace-eyebrow">{guide.audience}</p><h2 className="mb-4 text-lg font-semibold">{guide.title}</h2>
      <WorkflowSteps steps={guide.steps} /><p className="text-sm leading-7 text-zinc-500">{guide.description}</p>
      {guide.href && <Link className="workspace-button mt-4" href={guide.href}>{guide.action} →</Link>}
    </section>)}</div>
  </AppShell>;
}
