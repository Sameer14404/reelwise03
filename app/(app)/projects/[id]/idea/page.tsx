import { PlaceholderScreen } from '@/components/placeholder-screen';
import { requirePageSession } from '@/src/auth/page';

export const metadata = { title: 'Idea — Reelwise' };

export default async function IdeaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePageSession(`/projects/${encodeURIComponent(id)}/idea`);
  return <PlaceholderScreen title="Idea" purpose="Topic, optional audience and notes, brainstorming and voice choice." />;
}
