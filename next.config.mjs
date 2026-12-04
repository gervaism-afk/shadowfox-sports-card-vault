/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  deploymentId: process.env.VERCEL_GIT_COMMIT_SHA,
  env: { NEXT_PUBLIC_SHADOWFOX_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA || process.env.SHADOWFOX_BUILD_ID || "" },
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return { beforeFiles: [{
      source: "/",
      has: [{ type: "host", value: "(?:www\\.)?shadowfoxcards\\.ca" }],
      destination: "/shop",
    }] };
  },
};

export default nextConfig;
