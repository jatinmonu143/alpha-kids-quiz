/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    // Avoid "inferred workspace root" warnings when other lockfiles exist.
    root: process.cwd(),
  },
};

export default nextConfig;
