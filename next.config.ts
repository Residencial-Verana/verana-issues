import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Reports carry up to 3 photos of at most 1.4 MB each (src/lib/photos.ts); Vercel caps a request at 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  // The certificate PDF embeds these fonts, read from disk at request time.
  outputFileTracingIncludes: {
    "/api/polls/*/certificate": [
      "./node_modules/@fontsource/atkinson-hyperlegible-*/files/*-latin-{400,700}-normal.woff",
    ],
  },
  // Dev logs would print Server Function arguments next to the session: reports and comments stay out of the terminal.
  logging: { serverFunctions: false },
  // scripts/demo.sh: only these Supabase paths are reachable through the tunnel, never the REST API or
  // auth admin, since the local stack's secret key is the same on every computer.
  async rewrites() {
    const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (process.env.NEXT_PUBLIC_SUPABASE_THROUGH_APP !== "1" || !supabase) return [];
    return [
      "/realtime/v1/websocket", // live ranking and turnout
      "/rest/v1/rpc/audit_chain", // "Comprobar todo el registro"
      "/auth/v1/token", // session refresh for the two above
      "/storage/v1/object/sign/:path*", // signed photo links
    ].map((source) => ({ source, destination: `${supabase}${source}` }));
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
