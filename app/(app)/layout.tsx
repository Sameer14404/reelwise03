import type { ReactNode } from 'react';
import { AppHeader } from '@/components/app/app-header';
import { pageSession } from '@/src/auth/page';

/** Frame for signed-in screens. The pages themselves enforce sign-in; see requirePageSession. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await pageSession();
  return (
    <div className="min-h-screen bg-surface font-body text-body-md text-on-surface">
      {session && <AppHeader name={session.user.name} email={session.user.email} />}
      {children}
    </div>
  );
}
