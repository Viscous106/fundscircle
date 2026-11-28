import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is off: every screen reads the chain from the browser, so there is nothing to cache on the server.
  turbopack: {
    // @anchor-lang/core's browser bundle still contains a Node-only `require("fs")` (local-wallet helper we never call).
    resolveAlias: { fs: { browser: "./lib/shims/empty.ts" } },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
