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
  const sheetId = process.env.BOOKS_SHEET_ID;
  return (
    <main className={`${m.page} ${a.wide}`}>
      <header className={a.pageHead}>
        <div>
          <h1>{t.books.pageTitle}</h1>
          <p className={b.hint}>{t.books.pageHint}</p>
        </div>
        <div className={b.headActions}>
          {sheetId && (
            <a href={`https://docs.google.com/spreadsheets/d/${sheetId}`} target="_blank" rel="noreferrer" className={b.btnGhost}>
              <Icon name="external" size={16} /> {t.books.sheetLink}
            </a>
          )}
          <Link href="/admin/record" className={b.btn}>
            <Icon name="mic" size={17} /> {t.books.addLink}
          </Link>
        </div>
      </header>
      <BooksDashboard initialEntries={entries} initialConfig={config} />
    </main>
  );
}
