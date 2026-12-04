/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  deploymentId: process.env.VERCEL_GIT_COMMIT_SHA,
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
