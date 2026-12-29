import { PlaceholderScreen } from '@/components/placeholder-screen';
import { requirePageSession } from '@/src/auth/page';

export const metadata = { title: 'Video — Reelwise' };

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePageSession(`/projects/${encodeURIComponent(id)}/video`);
  return <PlaceholderScreen title="Video" purpose="Generation progress, then the player, caption edits and revisions." />;
}
