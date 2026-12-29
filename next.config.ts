import type { NextConfig } from 'next';

const config: NextConfig = {
  // Remotion ships native binaries and its own bundler; it must never be bundled into the web app.
  serverExternalPackages: ['@remotion/bundler', '@remotion/renderer', 'mongodb'],
  poweredByHeader: false,
};

export default config;
