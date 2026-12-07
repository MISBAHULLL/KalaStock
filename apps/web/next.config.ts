import type { NextConfig } from "next";

const internalApiUrl = process.env["INTERNAL_API_URL"] ?? "http://127.0.0.1:3001";

const nextConfig: NextConfig = {
  transpilePackages: ["@kalastock/ui", "@kalastock/contracts"],
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${internalApiUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
