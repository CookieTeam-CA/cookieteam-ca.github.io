import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentUpgrade: "security",
    serverActions: { bodySizeLimit: "4mb" },
  },
  // The Wrapped pictures read these files at runtime, which static analysis cannot see.
  outputFileTracingIncludes: {
    "/stats/wrapped/**/bild/**": ["./public/wrapped/world.webp", "./public/wrapped/claims.json", "./public/wrapped/lands/**", "./public/wrapped/skins/**", "./public/fonts/Nexa-Heavy.woff", "./public/minilogo.png", "./public/minecraft/sprites.webp", "./node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf"],
  },
  async headers() {
    return [{
      // Frozen snapshot, only replaced by `wrapped:build`.
      source: "/wrapped/:path*",
      headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
    }, {
      source: "/cookiecapes/account/:path*",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cache-Control", value: "private, no-store, max-age=0" },
      ],
    }];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.discordapp.com',
        pathname: '**',
      },
      {
        protocol: 'https',
        hostname: 'crafthead.net',
        pathname: '**',
      },
    ],
  },
};

export default nextConfig;
