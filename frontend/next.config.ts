import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // End-to-end runs start PGlite inside the server (instrumentation.ts); it loads its own WASM files.
  serverExternalPackages: ["@electric-sql/pglite"],
  // The site deploys as a Vercel service, which has no image optimiser (/_next/image is a 404
  // there), so pictures are served from their files as they are.
  images: { unoptimized: true },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
