import { serve } from 'inngest/next';
import { inngest } from '@/src/workflows/client';
import { functions } from '@/src/workflows/functions';

export const { GET, POST, PUT } = serve({ client: inngest, functions });
