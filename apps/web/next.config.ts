import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@lamp/schema", "@lamp/behavior-engine"],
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
