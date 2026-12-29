import { ProjectHeader } from '@/components/app/project-header';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { requirePageProject } from '@/src/auth/page';

export const metadata = { title: 'Storyboard — Reelwise' };

export default async function StoryboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { title, revision } = await requirePageProject(id, 'storyboard');
  return (
    <main className="flex max-w-none flex-col gap-6 px-4 pb-10 pt-4 lg:pl-5 lg:pr-page-margin lg:pt-6">
      <ProjectHeader project={{ id, title, revision }} step="storyboard" />
      <PlaceholderScreen title="Storyboard" purpose="Scene cards with narration and previews, inline edits and revision chat." />
    </main>
  );
}
