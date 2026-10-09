import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 開發用的 Next.js 浮動按鈕會蓋住左下角的導覽項目
  devIndicators: false,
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
