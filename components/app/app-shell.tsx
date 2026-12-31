'use client';

import {
  Camera, CircleAlert, CircleCheck, Clock, FilePenLine, Globe, Menu, PanelLeftClose, PanelLeftOpen, Plus, Settings, SquarePlay, X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { toProjectFilter, type ProjectFilter } from '@/src/contracts/project';
import { CreateVideo } from './create-video';
import { Modal } from './modal';
import { SignOutButton } from './sign-out-button';

const VIDEOS: { filter: ProjectFilter; label: string; icon: LucideIcon }[] = [
  { filter: 'all', label: 'All videos', icon: SquarePlay },
  { filter: 'drafts', label: 'Drafts', icon: FilePenLine },
  { filter: 'ready', label: 'Ready', icon: CircleCheck },
  { filter: 'scheduled', label: 'Scheduled', icon: Clock },
  { filter: 'published', label: 'Published', icon: Globe },
  { filter: 'needs_attention', label: 'Needs attention', icon: CircleAlert },
];

const iconButton =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-surface-dark/80 transition-colors duration-state-change hover:bg-on-surface-dark/10 hover:text-on-surface-dark focus-visible:outline-accent';
const wordmark = 'font-display text-headline-md tracking-tight';

/** From the Stitch screens "Dashboard sidebar", "Sidebar collapsed" and "Drawer (Mobile)". */
export function AppShell({ name, instagram, startCollapsed, children }: { name: string; /** The connected account. */ instagram: string | null; startCollapsed: boolean; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const [collapsed, setCollapsed] = useState(startCollapsed);
  const [drawer, setDrawer] = useState(false);
  // On phones a video's own name takes the place of the wordmark, next to the menu button.
  const inProject = pathname.startsWith('/projects/');

  // Pages cannot extend the session cookie while rendering, so this request does it for people who keep using the app.
  useEffect(() => {
    fetch('/api/session').catch(() => {});
  }, [pathname]);
  useEffect(() => setDrawer(false), [pathname, query]);
  // The drawer is hidden on wide screens, and an open one would still block the page.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1024px)');
    const close = () => wide.matches && setDrawer(false);
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);

  // Back and Forward show a remembered copy of the page, which misses anything changed since.
  useEffect(() => {
    const refresh = () => setTimeout(() => router.refresh());
    window.addEventListener('popstate', refresh);
    return () => window.removeEventListener('popstate', refresh);
  }, [router]);

  function toggle() {
    // A cookie, so the server already draws the right width on the next visit.
    document.cookie = `sidebar=${collapsed ? 'open' : 'collapsed'}; path=/; max-age=31536000; samesite=lax`;
    setCollapsed(!collapsed);
  }

  return (
    <div className="relative min-h-screen bg-surface font-body text-body-md text-on-surface antialiased">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[url('/images/landing/paper_grain.jpg')] bg-[length:420px_420px] bg-repeat opacity-25 mix-blend-multiply"
      />

      <aside
        aria-label="Sidebar"
        className={`fixed bottom-4 left-4 top-4 z-20 hidden flex-col rounded-xl bg-surface-dark text-on-surface-dark shadow-[0_16px_40px_-10px_rgba(11,11,11,0.22)] lg:flex ${
          collapsed ? 'w-[76px] items-center px-2 py-4 [@media(max-height:700px)]:overflow-y-auto' : 'w-[248px] overflow-y-auto p-4'
        }`}
      >
        <div className={collapsed ? 'mb-3' : 'flex items-center justify-between gap-2 px-1 pb-3'}>
          {!collapsed && (
            <Link href="/dashboard" className={`${wordmark} focus-visible:outline-accent`}>
              Reelwise
            </Link>
          )}
          <button type="button" onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className={iconButton}>
            {collapsed ? <PanelLeftOpen size={20} aria-hidden="true" /> : <PanelLeftClose size={20} aria-hidden="true" />}
          </button>
        </div>
        <SidebarBody name={name} instagram={instagram} collapsed={collapsed} />
      </aside>

      <header className={`z-20 flex items-center gap-3 px-4 pt-4 lg:hidden ${inProject ? 'absolute left-0 top-0' : 'relative'}`}>
        <button
          type="button"
          onClick={() => setDrawer(true)}
          aria-label="Open menu"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-outline bg-surface-card focus-visible:outline-primary"
        >
          <Menu size={20} aria-hidden="true" />
        </button>
        {!inProject && (
          <Link href="/dashboard" className={`${wordmark} focus-visible:outline-primary`}>
            Reelwise
          </Link>
        )}
      </header>
      {drawer && (
        <Modal
          label="Menu"
          onClose={() => setDrawer(false)}
          className="m-0 h-dvh max-h-none w-[300px] max-w-[85vw] rounded-r-xl bg-surface-dark text-on-surface-dark shadow-[16px_0_48px_rgba(11,11,11,0.28)] backdrop:bg-surface-dark/55 lg:hidden"
        >
          <div className="flex min-h-full flex-col p-4">
            <div className="flex items-center justify-between gap-2 px-1 pb-3">
              <Link href="/dashboard" onClick={() => setDrawer(false)} className={`${wordmark} focus-visible:outline-accent`}>
                Reelwise
              </Link>
              <button type="button" onClick={() => setDrawer(false)} aria-label="Close menu" className={iconButton}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <SidebarBody name={name} instagram={instagram} collapsed={false} />
          </div>
        </Modal>
      )}

      <div className={`relative z-10 ${collapsed ? 'lg:pl-[92px]' : 'lg:pl-[264px]'}`}>{children}</div>
    </div>
  );
}

function SidebarBody({ name, instagram, collapsed }: { name: string; instagram: string | null; collapsed: boolean }) {
  const pathname = usePathname();
  const filter = toProjectFilter(useSearchParams().get('filter'));
  const initials = name.split(/\s+/).filter(Boolean).map((word) => word[0]!.toUpperCase());
  const avatar = [initials[0], initials.length > 1 ? initials.at(-1) : ''].join('');
  const divider = <div role="separator" className={`my-3 border-t border-on-surface-dark/15 ${collapsed ? 'w-8' : ''}`} />;
  const group = `flex flex-col ${collapsed ? 'items-center gap-1.5' : 'gap-1'}`;
  return (
    <>
      <div className="relative mb-5">
        <CreateVideo
          label={collapsed ? 'Create video' : undefined}
          className={`inline-flex items-center justify-center gap-2 rounded-full bg-accent text-[15px] text-on-accent transition-transform duration-state-change ease-state-change hover:brightness-95 focus-visible:outline-on-surface-dark active:scale-95 ${
            collapsed ? 'h-11 w-11' : 'min-h-[44px] w-full px-4 py-2.5'
          }`}
          errorClassName={
            collapsed
              ? 'absolute left-[60px] top-0 z-30 w-56 rounded-lg border border-outline bg-surface-card px-3 py-2 text-label-md text-red-700 shadow-lg'
              : 'mt-gutter-sm px-1 text-label-md text-red-300'
          }
        >
          <Plus size={20} aria-hidden="true" />
          {!collapsed && 'Create video'}
        </CreateVideo>
      </div>
      <nav aria-label="Main" className={collapsed ? 'flex flex-col items-center' : ''}>
        {!collapsed && <p className="px-3 pb-1 text-[13px] text-text-muted-dark">Videos</p>}
        <div className={group}>
          {VIDEOS.map((item) => (
            <NavLink
              key={item.filter}
              href={item.filter === 'all' ? '/dashboard' : `/dashboard?filter=${item.filter}`}
              label={item.label}
              icon={item.icon}
              current={pathname === '/dashboard' && filter === item.filter}
              collapsed={collapsed}
            />
          ))}
        </div>
        {divider}
        <div className={group}>
          <NavLink href="/settings" label="Instagram" note={instagram ? `@${instagram}` : 'Not connected'} icon={Camera} current={false} collapsed={collapsed} />
          <NavLink href="/settings" label="Settings" icon={Settings} current={pathname === '/settings'} collapsed={collapsed} />
        </div>
      </nav>
      <div
        className={`mt-auto flex items-center border-t border-on-surface-dark/15 pt-3 ${collapsed ? 'w-full flex-col gap-1' : 'justify-between gap-2'}`}
      >
        <div className="flex min-w-0 items-center gap-2.5" title={name}>
          <span aria-hidden={!collapsed} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-[15px] text-on-surface">
            {avatar}
          </span>
          {!collapsed && <span className="truncate text-[15px]">{name}</span>}
        </div>
        <SignOutButton />
      </div>
    </>
  );
}

function NavLink(props: { href: string; label: string; note?: string; icon: LucideIcon; current: boolean; collapsed: boolean }) {
  const { href, label, note, icon: Icon, current, collapsed } = props;
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      aria-label={collapsed ? [label, note].filter(Boolean).join(', ') : undefined}
      className={`group relative flex items-center rounded-full text-[15px] transition-colors duration-state-change focus-visible:outline-accent ${
        current ? 'bg-surface text-on-surface' : 'hover:bg-on-surface-dark/10'
      } ${collapsed ? 'h-11 w-11 justify-center' : 'min-h-[44px] gap-3 px-3.5 py-2'}`}
    >
      <Icon size={20} className="shrink-0" aria-hidden="true" />
      {collapsed ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[60px] z-30 whitespace-nowrap rounded-lg border border-outline bg-surface-card px-3 py-1.5 text-label-lg text-on-surface-card opacity-0 shadow-[0_12px_28px_-6px_rgba(11,11,11,0.18)] group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          {label}
        </span>
      ) : (
        <span className="flex min-w-0 flex-col leading-tight">
          {label}
          {note && <span className="truncate text-[12px] text-text-muted-dark">{note}</span>}
        </span>
      )}
    </Link>
  );
}
