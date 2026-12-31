import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app/app-shell';
import { pageSession } from '@/src/auth/page';
import { readConnection } from '@/src/domain/connection';

/** Frame for signed-in screens. The pages themselves enforce sign-in; see requirePageSession. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await pageSession();
  if (!session) return children;
  const { state, account } = await readConnection({ ownerId: session.user.id });
  return (
    <AppShell instagram={state === 'connected' ? account!.username : null} name={session.user.name} startCollapsed={(await cookies()).get('sidebar')?.value === 'collapsed'}>
      {children}
    </AppShell>
  );
}
