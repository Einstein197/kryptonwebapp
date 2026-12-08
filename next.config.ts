import type { NextConfig } from "next";

// Baked into the client bundle at build time so the running app always
// knows its own version. Vercel sets VERCEL_GIT_COMMIT_SHA automatically
// per deploy; locally it falls back to "dev".
const appVersion = (process.env.VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 7);

const nextConfig: NextConfig = {
  /* config options here */
  env: {
    NEXT_PUBLIC_APP_VERSION: appVersion,
  },
  cacheComponents: true,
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
