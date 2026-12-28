import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: false,
  partialPrefetching: false,
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
