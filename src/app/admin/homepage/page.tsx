import { redirect } from 'next/navigation';
import { AuthService } from '@/services/auth';
import { HomepageAppearanceEditor } from '@/components/marketing/HomepageAppearanceEditor';

export default async function HomepageAppearancePage() {
  const session = await AuthService.getSession();
  if (!session) redirect('/login');
  if (session.role !== 'owner_admin') redirect('/dashboard');
  return <HomepageAppearanceEditor />;
}
