"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import s from "./shell.module.css";
import Icon, { type IconName } from "../Icon";
import { LangToggle, useAdmin } from "./AdminLang";
import type { AdminDict } from "@/lib/admin-i18n";

const LINKS: { href: string; label: keyof AdminDict["shell"]["links"]; icon: IconName; badge?: boolean }[] = [
  { href: "/admin", label: "home", icon: "home" },
  { href: "/admin/orders", label: "orders", icon: "orders", badge: true },
  { href: "/admin/finance", label: "finance", icon: "chart" },
  { href: "/admin/record", label: "record", icon: "mic" },
  { href: "/admin/books", label: "books", icon: "wallet" },
  { href: "/admin/payments", label: "payments", icon: "card" },
  { href: "/admin/pricing", label: "pricing", icon: "tag" },
  { href: "/admin/templates", label: "templates", icon: "layout" },
  { href: "/admin/music", label: "music", icon: "music" },
  { href: "/admin/team", label: "team", icon: "users" },
  { href: "/admin/settings", label: "settings", icon: "settings" },
];

/** Dashboard frame: sidebar on desktop, top bar + drawer on mobile. */
export default function AdminShell({ name, pending, children }: { name: string; pending: number; children: ReactNode }) {
  const { t, lang, dir } = useAdmin();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [path]);

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
  }

  const active = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));

  return (
    <div className={s.shell} dir={dir} lang={lang}>
      <header className={s.topbar}>
        <button type="button" className={s.menuBtn} aria-label={t.shell.menu} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <Icon name="menu" size={20} />
        </button>
        <span className={s.brand}>{t.shell.title}</span>
        {pending > 0 && (
          <Link href="/admin/orders?f=pending" className={s.pendingPill}>
            {t.shell.pendingPill(pending)}
          </Link>
        )}
      </header>

      <aside className={s.sidebar} data-open={open}>
        <div className={s.sideHead}>
          <strong>{t.shell.title}</strong>
          <small>{t.shell.welcome(name)}</small>
        </div>
        <nav aria-label={t.shell.title}>
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={s.link} aria-current={active(l.href) ? "page" : undefined}>
              <Icon name={l.icon} size={19} className={s.icon} />
              <span>{t.shell.links[l.label]}</span>
              {l.badge && pending > 0 && <span className={s.badge}>{pending}</span>}
            </Link>
          ))}
        </nav>
        <div className={s.sideFoot}>
          <div className={s.footRow}>
            <a href="/" target="_blank" rel="noopener noreferrer" className={`${s.link} ${s.footLink}`}>
              <Icon name="external" size={19} className={s.icon} />
              <span>{t.shell.site}</span>
            </a>
            <LangToggle />
          </div>
          <button type="button" className={s.logout} onClick={logout}>
            <Icon name="logout" /> {t.shell.logout}
          </button>
        </div>
      </aside>
      {open && <button type="button" className={s.scrim} aria-label={t.shell.closeMenu} onClick={() => setOpen(false)} />}

      <div className={s.content}>{children}</div>
    </div>
  );
}
