import type { NextConfig } from 'next';

const config: NextConfig = {
  // Remotion ships native binaries and its own bundler; it must never be bundled into the web app.
  serverExternalPackages: ['@remotion/bundler', '@remotion/renderer', 'mongodb'],
  poweredByHeader: false,
  // Stops other websites from showing Reelwise inside their own pages.
  headers: async () => [
    { source: '/:path*', headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }] },
  ],
};

export default config;
