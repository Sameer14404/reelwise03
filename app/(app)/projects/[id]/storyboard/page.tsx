import { StoryboardScreen } from '@/components/storyboard/storyboard-screen';
import { pageSession, requirePageProject } from '@/src/auth/page';
import { openSteps } from '@/src/contracts/project';
import { readStoryboard } from '@/src/domain/storyboards';

export const metadata = { title: 'Storyboard — Reelwise' };

export default async function StoryboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await requirePageProject(id, 'storyboard');
  const { title, revision } = found;
  const initial = await readStoryboard({ ownerId: (await pageSession())!.user.id }, id);
  return <StoryboardScreen key={id} project={{ id, title, revision }} open={openSteps(found)} initial={initial} />;
}
