import { PlaceholderScreen } from '@/components/placeholder-screen';
import { requirePageSession } from '@/src/auth/page';

export const metadata = { title: 'Settings — Reelwise' };

export default async function SettingsPage() {
  await requirePageSession('/settings');
  return <main><PlaceholderScreen title="Settings" purpose="Timezone, default voice and Instagram connection." /></main>;
}
