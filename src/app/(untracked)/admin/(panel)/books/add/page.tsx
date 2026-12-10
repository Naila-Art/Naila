import Link from "next/link";
import m from "@/components/manage/manage.module.css";
import a from "@/components/admin/admin.module.css";
import b from "@/components/admin/books.module.css";
import BooksQuickAdd from "@/components/admin/BooksQuickAdd";
import { getAdminT } from "@/lib/admin-lang-server";
import { currentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** /admin/books/add: say or type one money movement; the AI fills the entry for a quick check. */
export default async function BooksAddPage() {
  const { t } = await getAdminT();
  const admin = await currentAdmin();
  return (
    <main className={m.page} style={{ maxWidth: 760, marginInline: "auto" }}>
      <header className={a.pageHead}>
        <h1>{t.books.addTitle}</h1>
        <Link href="/admin/books" className={b.btnGhost}>
          {t.books.backToBooks}
        </Link>
      </header>
      <div className={b.root}>
        <BooksQuickAdd adminName={admin?.name ?? ""} />
      </div>
    </main>
  );
}
