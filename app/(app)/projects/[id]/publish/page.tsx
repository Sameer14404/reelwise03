import { PublishScreen } from '@/components/publish/publish-screen';
import { pageSession, requirePageProject } from '@/src/auth/page';
import { OUTCOMES } from '@/src/contracts/publish';
import { readPublish } from '@/src/domain/posts';

export const metadata = { title: 'Publish — Reelwise' };

export default async function PublishPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ instagram?: string }> }) {
  const { id } = await params;
  const { title, revision } = await requirePageProject(id, 'publish');
  const { instagram } = await searchParams;
  const initial = await readPublish({ ownerId: (await pageSession())!.user.id }, id);
  return <PublishScreen key={id} project={{ id, title, revision }} initial={initial} outcome={OUTCOMES.find((o) => o === instagram)} />;
}
