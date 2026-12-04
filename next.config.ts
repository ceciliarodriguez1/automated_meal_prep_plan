import type { NextConfig } from "next";
import { securityHeaders } from "./lib/request-guard";

const nextConfig: NextConfig = {
  // better-sqlite3 is a native module: keep it out of the server bundle.
  serverExternalPackages: ["better-sqlite3"],
  // Do not say which server this is.
  poweredByHeader: false,
  experimental: {
    // proxy.ts reads each request first. Next.js keeps the body for the route up to this size:
    // a PDF for "New recipe" is 50 MB at most. proxy.ts refuses a larger body by its route.
    proxyClientMaxBodySize: "52mb",
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV === "development") }];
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
