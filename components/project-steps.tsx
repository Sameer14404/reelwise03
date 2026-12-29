'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const STEPS = [
  { slug: 'idea', label: 'Idea' },
  { slug: 'storyboard', label: 'Storyboard' },
  { slug: 'video', label: 'Video' },
  { slug: 'publish', label: 'Publish' },
] as const;

export function ProjectSteps({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Project steps">
      <ol className="steps">
        {STEPS.map(({ slug, label }, i) => {
          const href = `/projects/${projectId}/${slug}`;
          return (
            <li key={slug}>
              <Link href={href} aria-current={pathname === href ? 'step' : undefined}>
                {i + 1}. {label}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
