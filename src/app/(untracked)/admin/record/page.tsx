import type { Metadata } from "next";
import { redirect } from "next/navigation";
import BooksRecorder from "@/components/admin/BooksRecorder";
import { getAdminT } from "@/lib/admin-lang-server";
import { currentAdmin } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getAdminT();
  return { title: t.books.addTitle, robots: { index: false, follow: false } };
}
export const dynamic = "force-dynamic";

/** /admin/record: the full-screen recorder partners keep on their phones. Outside the dashboard shell on purpose. */
export default async function RecordPage() {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login?next=/admin/record");
  return <BooksRecorder adminName={admin.name} />;
}
