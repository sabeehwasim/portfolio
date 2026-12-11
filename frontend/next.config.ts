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
  // On Vercel, vercel.json sends /api/py/* to the Python service. Everywhere else (next start, next dev,
  // the browser tests) the site forwards it to a local uvicorn on port 8100 (beside the site's 3100; 8000 is
  // often taken on a developer's machine), or to PY_DEV_URL if set. Rewrites are fixed at build time, so
  // this follows the environment the site was built in. playwright.config.ts starts uvicorn on the same port.
  async rewrites() {
    if (process.env.VERCEL) return [];
    const python = process.env.PY_DEV_URL || "http://127.0.0.1:8100";
    return [{ source: "/api/py/:path*", destination: `${python}/api/py/:path*` }];
  },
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
