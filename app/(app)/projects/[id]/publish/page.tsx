import { PlaceholderScreen } from '@/components/placeholder-screen';
import { requirePageProject } from '@/src/auth/page';

export const metadata = { title: 'Publish — Reelwise' };

export default async function PublishPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePageProject(id, 'publish');
  return <PlaceholderScreen title="Publish" purpose="Download, post now or schedule the approved video." />;
}
