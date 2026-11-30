import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    localPatterns: [
      {
        pathname: "/images/**",
      },
      {
        pathname: "/api/property-images",
      },
      {
        pathname: "/admin/api/property-images",
      },
      {
        pathname: "/api/provider/property-detail-photos",
      },
      {
        pathname: "/admin/property-detail-photos",
      },
    ],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "vucekwajkvrlcxzpqolc.supabase.co",
        pathname: "/storage/v1/object/public/property-images/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
