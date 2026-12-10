import { redirect } from "next/navigation";

/** Old address of the recorder; it now has its own full-screen page. */
export default function BooksAddPage() {
  redirect("/admin/record");
}
