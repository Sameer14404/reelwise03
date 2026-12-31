import { IdeaScreen } from '@/components/idea/idea-screen';
import { pageSession, requirePageProject } from '@/src/auth/page';
import { openSteps } from '@/src/contracts/project';
import { readDraft } from '@/src/domain/drafts';

export const metadata = { title: 'Idea — Reelwise' };

export default async function IdeaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await requirePageProject(id, 'idea');
  const draft = await readDraft({ ownerId: (await pageSession())!.user.id }, id);
  return <IdeaScreen key={id} project={{ id, title: project.title, revision: project.revision }} draft={draft} open={openSteps(project)} />;
}
