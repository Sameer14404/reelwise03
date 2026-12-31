import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** By page: when the server read the data that the page was last opened with. */
const opened = new Map<string, number>();

/** The browser's Back button shows a page as it was first loaded, so this asks for the latest version. */
export function useRefreshOnBack(page: string, loadedAt: number | undefined) {
  const router = useRouter();
  useEffect(() => {
    if (loadedAt === undefined) return;
    if (loadedAt <= (opened.get(page) ?? 0)) router.refresh();
    opened.set(page, loadedAt);
  }, [page, loadedAt, router]);
}
