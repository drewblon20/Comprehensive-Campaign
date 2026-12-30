import type { NextConfig } from "next";

// Browser security settings sent with every response (see the Security page and the HECVAT answers).
const securityHeaders = [
  // Pages get a stricter, per-request policy with a nonce from src/middleware.ts.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: 'camera=(self "https://tavus.daily.co"), microphone=(self "https://tavus.daily.co"), display-capture=(self "https://tavus.daily.co"), geolocation=(), payment=(), usb=(), interest-cohort=()' },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // CRM exports are uploaded through server actions (default limit 1 MB). The hosting
  // platform caps a request at about 4.5 MB, so each file is sent on its own, up to 4 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
