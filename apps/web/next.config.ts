import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@kalastock/ui", "@kalastock/contracts"],
};

export default nextConfig;
