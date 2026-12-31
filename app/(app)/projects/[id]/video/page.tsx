import { VideoScreen } from '@/components/video/video-screen';
import { pageSession, requirePageProject } from '@/src/auth/page';
import { openSteps } from '@/src/contracts/project';
import { readVideo } from '@/src/domain/videos';

export const metadata = { title: 'Video — Reelwise' };

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await requirePageProject(id, 'video');
  const { title, revision } = found;
  const initial = await readVideo({ ownerId: (await pageSession())!.user.id }, id);
  return <VideoScreen key={id} project={{ id, title, revision }} open={openSteps(found)} initial={initial} />;
}
