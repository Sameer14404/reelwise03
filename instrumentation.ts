import { configStatus } from './src/config/env';

/** Next.js runs this once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && configStatus().database) (await import('./src/workflows/scheduler')).startScheduler();
}
