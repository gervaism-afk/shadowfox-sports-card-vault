import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/login",
    name: "ShadowFox Sports Card Vault",
    short_name: "Card Vault",
    description: "Your hockey and baseball card collection, scans and checklists.",
    start_url: "/vault",
    scope: "/",
    display: "standalone",
    background_color: "#091c34",
    theme_color: "#091c34",
    icons: [
      { src: "/icons/shadowfox-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/shadowfox-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/shadowfox-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
