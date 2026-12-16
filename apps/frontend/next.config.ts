import type { NextConfig } from "next";

const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

/**
 * Where `/api/*` on this site is proxied: `BACKEND_URL` (server-only), else
 * the API URL when it is absolute. A relative API URL (`/api`) points at this
 * site itself, so without `BACKEND_URL` there is nothing to proxy to and no
 * rewrite is added (it would rewrite `/api` to itself).
 */
const backendOrigin = [process.env.BACKEND_URL, rawApiUrl]
  .find((url) => url && /^https?:\/\//i.test(url))
  ?.replace(/\/$/, "")
  .replace(/\/api$/, "");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      // User stories are called Features now.
      {
        source: "/projects/:projectId/stories",
        destination: "/projects/:projectId/features",
        permanent: false,
      },
      {
        source: "/projects/:projectId/stories/:path*",
        destination: "/projects/:projectId/features/:path*",
        permanent: false,
      },
      // Step 3 of the setup wizard used to be Team & roles.
      {
        source: "/projects/:projectId/setup/team",
        destination: "/projects/:projectId/setup/preview",
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return backendOrigin
      ? [
          {
            source: "/api/:path*",
            destination: `${backendOrigin}/api/:path*`,
          },
        ]
      : [];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    agentUpgrade: "security",
  },
};

export default nextConfig;
