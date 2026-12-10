import type { Metadata } from "next";
import TemplatesAdmin from "@/components/admin/TemplatesAdmin";
import { getAdminT } from "@/lib/admin-lang-server";
import { listTemplates, templateUsage } from "@/lib/store";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getAdminT();
  return { title: t.shell.links.templates, robots: { index: false, follow: false } };
}

export default async function Page() {
  return <TemplatesAdmin initialTemplates={await listTemplates()} initialUsage={await templateUsage()} />;
}
