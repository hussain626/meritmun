import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The certificate artwork is read from disk at request time, not imported.
  outputFileTracingIncludes: {
    "/delegate/certificate/artwork": ["./assets/certificate/**/*"],
  },
  experimental: {
    serverActions: {
      // Payment confirmation uploads a transfer screenshot (capped at 4 MB in
      // lib/admin/payment-proof.ts); leave room for multipart overhead.
      bodySizeLimit: "5mb",
    },
  },
};

export default nextConfig;
