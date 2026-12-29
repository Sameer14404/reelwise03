import { ProjectHeader } from '@/components/app/project-header';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { requirePageProject } from '@/src/auth/page';

export const metadata = { title: 'Video — Reelwise' };

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { title, revision } = await requirePageProject(id, 'video');
  return (
    <main className="flex max-w-none flex-col gap-6 px-4 pb-10 pt-4 lg:pl-5 lg:pr-page-margin lg:pt-6">
      <ProjectHeader project={{ id, title, revision }} step="video" />
      <PlaceholderScreen title="Video" purpose="Making the video is not built yet. An approved storyboard is kept, and this screen will turn it into a video." />
    </main>
  );
}
