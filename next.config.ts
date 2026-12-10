import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The certificate PDF embeds these fonts, read from disk at request time.
  outputFileTracingIncludes: {
    "/api/polls/*/certificate": [
      "./node_modules/@fontsource/atkinson-hyperlegible-*/files/*-latin-{400,700}-normal.woff",
    ],
  },
  // Dev logs would print Server Function arguments next to the session: reports and comments stay out of the terminal.
  logging: { serverFunctions: false },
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
