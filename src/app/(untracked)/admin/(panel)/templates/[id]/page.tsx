import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TemplatePreview from "@/components/TemplatePreview";
import { getAdminT } from "@/lib/admin-lang-server";
import { findTemplate } from "@/lib/store";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getAdminT();
  return { title: t.meta.templatePreview, robots: { index: false, follow: false } };
}

export default async function Preview({ params }: Props) {
  const { id } = await params;
  const template = await findTemplate(id);
  if (!template) notFound();
  return <TemplatePreview template={template} />;
}
