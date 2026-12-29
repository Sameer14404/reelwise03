/** Media gateway. Denies everything until grant checks against the app are implemented. */
export default {
  async fetch(): Promise<Response> {
    return new Response('Not found', {
      status: 404,
      headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
    });
  },
} satisfies ExportedHandler;
