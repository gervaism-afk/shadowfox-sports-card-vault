"use client";

import {useBetaVisit} from "@/lib/beta-visit";
import SupportLinks from "./SupportLinks";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AppHeader, { isVaultRouteActive } from "@/components/AppHeader";
import { useAuth } from "@/components/AuthProvider";
import { useCardSize } from "@/lib/preferences/card-size";
import CollectorGreeting from "./CollectorGreeting";
import OfflineCards from "./OfflineCards";
import VaultIcon from "@/components/VaultIcon";

const sidebarLinks = [
  { href: "/vault", label: "Overview", icon: "home" },
  { href: "/collection", label: "All cards", icon: "grid" },
  { href: "/tim-hortons", label: "Tim Horton Collections", icon: "cup" },
  { href: "/scan", label: "Scan a card", icon: "scan" },
  { href: "/sets", label: "Set completion", icon: "stack", group: "Organize" },
  { href: "/binders", label: "Binders", icon: "binder" },
  { href: "/want-list", label: "Want list", icon: "heart" },
  { href: "/analytics", label: "Insights", icon: "chart", group: "Tools" },
  { href: "/market", label: "Market pricing", icon: "trend" },
  { href: "/transactions", label: "Purchases & sales", icon: "receipt" },
  { href: "/backup", label: "Sync & Backup Centre", icon: "shield" },
];

export default function PageShell({ title, heading, children, savedName }: { title?: string; heading?: React.ReactNode; savedName?: string; children: React.ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  useBetaVisit(pathname.startsWith("/admin") ? undefined : user?.id);
  const { size } = useCardSize(user?.id);

  return (
    <div className={user ? "vaultAppShell" : "vaultGuestShell"} data-card-size={size}>
      <AppHeader />
      {user && pathname !== "/login" && <CollectorGreeting className="overviewGreeting" savedName={savedName} />}
      <main className="appLayout" id="main-content" tabIndex={-1}>
        {(heading || title) && (
          <div className="vaultTitleRow">
            {heading ?? <h1 className="pageTitle">{title}</h1>}
          </div>
        )}
        <div className="appMain">
          <div className="container vaultContent">
            {user && <OfflineCards key={user.id} owner={user.id}/>}
            {children}
            <SupportLinks/>
          </div>
        </div>
        {user ? <aside className="appSidebar" aria-label="Vault sidebar">
          <nav aria-label="Vault navigation">
            {sidebarLinks.map((item) => <div key={item.href}>
              {item.group && <div className="sidebarGroup">{item.group}</div>}
              <Link href={item.href} className={`sidebarNavLink${isVaultRouteActive(pathname, item.href) ? " sidebarNavLinkActive" : ""}`} aria-current={isVaultRouteActive(pathname, item.href) ? "page" : undefined}><VaultIcon name={item.icon} size={17} /><span>{item.label}</span></Link>
            </div>)}
          </nav>
        </aside> : null}
      </main>
    </div>
  );
}
