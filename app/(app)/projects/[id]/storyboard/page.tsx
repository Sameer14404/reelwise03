import { PlaceholderScreen } from '@/components/placeholder-screen';
import { requirePageProject } from '@/src/auth/page';

export const metadata = { title: 'Storyboard — Reelwise' };

export default async function StoryboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePageProject(id, 'storyboard');
  return <PlaceholderScreen title="Storyboard" purpose="Scene cards with narration and previews, inline edits and revision chat." />;
}
