import { InstagramSettings } from '@/components/instagram/settings';
import { requirePageSession } from '@/src/auth/page';
import { OUTCOMES } from '@/src/contracts/publish';
import { readConnection } from '@/src/domain/connection';

export const metadata = { title: 'Settings — Reelwise' };

/** Only Instagram so far. Time zone and default voice are not designed yet. */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ instagram?: string }> }) {
  const { user } = await requirePageSession('/settings');
  const { instagram } = await searchParams;
  return (
    <main className="mx-0 flex max-w-3xl flex-col gap-gutter-lg px-4 pb-16 pt-5 lg:pl-5 lg:pt-page-margin">
      <h1 className="font-display text-display-lg-mobile lg:text-display-lg">Settings</h1>
      <InstagramSettings connection={await readConnection({ ownerId: user.id })} outcome={OUTCOMES.find((o) => o === instagram)} />
    </main>
  );
}
