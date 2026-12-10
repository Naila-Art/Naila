import type { ReactNode } from "react";
import { AdminLangProvider } from "@/components/admin/AdminLang";
import { getAdminLang } from "@/lib/admin-lang-server";

/** Admin language (EN/AR toggle, remembered in a cookie) for the login page and the dashboard. */
export default async function AdminRootLayout({ children }: { children: ReactNode }) {
  return <AdminLangProvider initialLang={await getAdminLang()}>{children}</AdminLangProvider>;
}
