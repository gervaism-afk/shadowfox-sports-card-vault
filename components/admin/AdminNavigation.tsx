"use client";
import PageShell from "../PageShell";
import Link from "next/link";
import { usePathname } from "next/navigation";
const tools = [
  ["/admin", "Users & collections", "Admin Dashboard"],
  ["/admin/beta", "Beta Management Centre"],
  ["/admin/content", "Site content", "Content Editor"],
  ["/admin/tools", "Catalogue tools"],
  ["/admin/system", "System status"],
  ["/admin/activity", "Activity history"],
];

export default function AdminNavigation({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const active = tools.find(([href]) => href === path);
  return (
    <PageShell title={active?.[2] ?? active?.[1]}>
    <section className="adminWorkspace">
      <nav className="adminToolNav" aria-label="Admin tools">
        {tools.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            aria-current={path === href ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <p className="helperText">
        Manage your site, collections and reference data.
      </p>
    </section>
    {children}
    </PageShell>
  );
}
