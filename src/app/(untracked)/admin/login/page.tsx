import type { Metadata } from "next";
import { redirect } from "next/navigation";
import LoginForm from "@/components/admin/LoginForm";
import { getAdminT } from "@/lib/admin-lang-server";
import { currentAdmin } from "@/lib/auth";
import { listAdminUsers } from "@/lib/store";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getAdminT();
  return { title: t.shell.loginTitle, robots: { index: false, follow: false } };
}
export const dynamic = "force-dynamic";

/** Dashboard sign-in. With no accounts yet, it creates the first one (needs the setup code). */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  // Only our own dashboard paths, so the link can't send people elsewhere after signing in.
  const raw = (await searchParams).next ?? "";
  const next = /^\/admin(\/[\w-]+)*$/.test(raw) && raw !== "/admin/login" ? raw : "/admin";
  if (await currentAdmin()) redirect(next);
  const firstRun = (await listAdminUsers()).length === 0;
  return <LoginForm firstRun={firstRun} next={next} />;
}
