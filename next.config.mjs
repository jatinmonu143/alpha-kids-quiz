/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async headers() {
    const headers = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
    ];
    if (process.env.APP_ENV === "staging") headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" });
    return [{ source: "/:path*", headers }];
  },
  turbopack: {
    // Avoid "inferred workspace root" warnings when other lockfiles exist.
    root: process.cwd(),
  },
};

export default nextConfig;
