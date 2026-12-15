import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@fathom/markets", "@fathom/contracts", "@fathom/solana", "@fathom/portfolio", "@fathom/execution"],
};

export default nextConfig;
