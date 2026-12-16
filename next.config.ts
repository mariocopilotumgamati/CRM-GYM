import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Solo desarrollo: permite abrir el sistema desde un teléfono en la red local (scripts/start-phone.ps1).
  ...(process.env.DEV_PHONE_HOST ? { allowedDevOrigins: [process.env.DEV_PHONE_HOST] } : {}),
  serverExternalPackages: ["pg"],
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};
export default nextConfig;
