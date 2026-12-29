import type { ReactNode } from 'react';
import { ProjectSteps } from '@/components/project-steps';

export default async function ProjectLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <>
      <ProjectSteps projectId={id} />
      <main>{children}</main>
    </>
  );
}
