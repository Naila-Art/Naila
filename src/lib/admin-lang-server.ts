import { cookies } from "next/headers";
import { ADMIN_LANG_COOKIE, adminDict, parseAdminLang, type AdminDict, type AdminLang } from "./admin-i18n";

/** Admin language chosen with the toggle (cookie), for server components. Arabic by default. */
export async function getAdminLang(): Promise<AdminLang> {
  return parseAdminLang((await cookies()).get(ADMIN_LANG_COOKIE)?.value);
}

export async function getAdminT(): Promise<{ lang: AdminLang; t: AdminDict }> {
  const lang = await getAdminLang();
  return { lang, t: adminDict[lang] };
}
