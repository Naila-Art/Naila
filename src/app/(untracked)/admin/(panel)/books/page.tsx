import Link from "next/link";
import m from "@/components/manage/manage.module.css";
import a from "@/components/admin/admin.module.css";
import b from "@/components/admin/books.module.css";
import BooksDashboard from "@/components/admin/BooksDashboard";
import Icon from "@/components/Icon";
import { getAdminT } from "@/lib/admin-lang-server";
import { getBooksConfig, listLedger } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Company books: every pound in and out, partner shares, budget and the agreed rules. */
export default async function BooksPage() {
  const { t } = await getAdminT();
  const [entries, config] = await Promise.all([listLedger(), getBooksConfig()]);
  return (
    <main className={`${m.page} ${a.wide}`}>
      <header className={a.pageHead}>
        <div>
          <h1>{t.books.pageTitle}</h1>
          <p className={b.hint}>{t.books.pageHint}</p>
        </div>
        <Link href="/admin/books/add" className={b.btn}>
          <Icon name="mic" size={17} /> {t.books.addLink}
        </Link>
      </header>
      <BooksDashboard initialEntries={entries} initialConfig={config} />
    </main>
  );
}
