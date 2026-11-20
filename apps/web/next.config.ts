import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@lamp/schema", "@lamp/behavior-engine"],
  // 같은 와이파이의 폰·태블릿에서 개발 서버에 접속할 때 Next 개발 리소스 차단을 푼다.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.16.*.*", "localhost"],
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
