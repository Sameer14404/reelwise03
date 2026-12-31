'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type ReactNode } from 'react';
import type { ProjectView } from '@/src/contracts/project';
import { send } from './request';

/** Makes a project and opens its first step. */
export function CreateVideo({
  title,
  className,
  errorClassName = 'mt-gutter-sm text-label-md text-red-700',
  label,
  children,
}: {
  title?: string;
  className: string;
  errorClassName?: string;
  label?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const [opening, startOpening] = useTransition();
  // Kept until it succeeds, so trying again after a lost reply cannot make a second project.
  const key = useRef<string>(undefined);

  async function create() {
    setState({ busy: true });
    key.current ??= crypto.randomUUID();
    const result = await send<ProjectView>('POST', '/api/projects', title ? { title } : {}, { 'Idempotency-Key': key.current });
    if ('error' in result) return setState({ busy: false, error: result.error });
    key.current = undefined;
    // Stays busy until the new page is there, so a second click cannot make a second project.
    startOpening(() => router.push(`/projects/${result.data.id}/idea`));
    setState({ busy: false });
  }

  return (
    <>
      <button type="button" onClick={create} disabled={state.busy || opening} aria-label={label} className={`${className} disabled:opacity-60`}>
        {children}
      </button>
      <p role="alert" className={`${errorClassName} empty:hidden`}>
        {state.error}
      </p>
    </>
  );
}
