import { VideoScreen } from '@/components/video/video-screen';
import { pageSession, requirePageProject } from '@/src/auth/page';
import { readVideo } from '@/src/domain/videos';

export const metadata = { title: 'Video — Reelwise' };

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { title, revision } = await requirePageProject(id, 'video');
  const initial = await readVideo({ ownerId: (await pageSession())!.user.id }, id);
  return <VideoScreen key={id} project={{ id, title, revision }} initial={initial} />;
}
