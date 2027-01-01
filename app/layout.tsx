import AppInstall from "@/components/AppInstall";
import ErrorMonitor from "@/components/ErrorMonitor";
import "./globals.css";
import "./vault-theme.css";
import type { Metadata } from "next";
import { AuthProvider } from "@/components/AuthProvider";

export const viewport = { themeColor: "#091c34" };

export const metadata: Metadata = {
  applicationName: "ShadowFox Sports Card Vault",
  appleWebApp: { capable: true, title: "Card Vault", statusBarStyle: "default" },
  icons: { apple: "/icons/shadowfox-maskable-512.png", icon: "/icons/shadowfox-192.png" },
  title: "ShadowFox Sports Card Vault",
  description: "Secure Hockey & Baseball card management",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><AppInstall><AuthProvider><ErrorMonitor/>{children}</AuthProvider></AppInstall></body>
    </html>
  );
}
