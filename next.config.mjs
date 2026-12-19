/** @type {import('next').NextConfig} */
const nextConfig = {
  // Security: never ship source maps, never hide type or lint errors, never advertise the framework.
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  reactStrictMode: true,
  distDir: process.env.DIST_DIR || '.next',
  // Native / WASM packages must not be bundled.
  serverExternalPackages: ['@node-rs/argon2', '@electric-sql/pglite', 'pg'],
  // No remote image hosts: the app serves its own images only.
  images: { remotePatterns: [], minimumCacheTTL: 60 },
  // The speech model library ships Node-only parts that the browser build must skip.
  webpack: (config) => {
    config.resolve.alias = { ...config.resolve.alias, sharp$: false, 'onnxruntime-node$': false };
    return config;
  },
};
export default nextConfig;
