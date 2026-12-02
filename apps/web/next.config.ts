import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@swiftdrop/shared", "@swiftdrop/transfer-engine"],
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
