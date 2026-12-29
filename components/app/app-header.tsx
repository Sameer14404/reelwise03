'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { SignOutButton } from './sign-out-button';

const NAV = [
  { href: '/dashboard', label: 'Videos', sections: ['/dashboard', '/projects'] },
  { href: '/settings', label: 'Settings', sections: ['/settings'] },
];

export function AppHeader({ name, email }: { name: string; email: string }) {
  const pathname = usePathname();
  // Pages cannot extend the session cookie while rendering, so this request does it for people who keep using the app.
  useEffect(() => {
    fetch('/api/session').catch(() => {});
  }, [pathname]);
  return (
    <header className="px-gutter-md pt-gutter-md sm:px-page-margin">
      <div className="mx-auto flex max-w-[1216px] flex-wrap items-center justify-between gap-x-gutter-lg gap-y-gutter-sm rounded-lg bg-surface-dark px-gutter-lg py-gutter-md max-sm:px-gutter-md">
        <Link href="/dashboard" className="font-display text-headline-md tracking-tight text-on-surface-dark focus-visible:outline-accent">
          Reelwise
        </Link>
        <nav aria-label="Primary" className="flex gap-gutter-xs max-sm:order-last max-sm:w-full">
          {NAV.map(({ href, label, sections }) => (
            <Link
              key={href}
              href={href}
              aria-current={sections.some((s) => pathname === s || pathname.startsWith(`${s}/`)) ? 'page' : undefined}
              className="rounded-full px-gutter-md py-2.5 font-label text-label-lg text-on-surface-dark transition-colors duration-state-change hover:bg-on-surface-dark/10 focus-visible:outline-accent aria-[current=page]:bg-surface aria-[current=page]:text-on-surface max-sm:flex-1 max-sm:text-center"
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex min-w-0 items-center gap-gutter-md">
          <span title={email} className="max-w-[180px] truncate text-label-md text-text-muted-dark max-sm:hidden">
            {name}
          </span>
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
