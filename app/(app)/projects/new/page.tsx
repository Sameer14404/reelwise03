import { PlaceholderScreen } from '@/components/placeholder-screen';
import { requirePageSession } from '@/src/auth/page';

export const metadata = { title: 'New video — Reelwise' };

export default async function NewProjectPage() {
  await requirePageSession('/projects/new');
  return <main><PlaceholderScreen title="New video" purpose="Creates an empty project, then opens the Idea step." /></main>;
}
