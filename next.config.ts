import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3", "sharp"],
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
};

export default nextConfig;
