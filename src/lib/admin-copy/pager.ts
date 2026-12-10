import { section } from "./define";

export const pager = section(
  {
    pagesOf: (label: string) => `صفحات ${label}`,
    range: (from: string, to: string, total: string) => `${from}–${to} من ${total}`,
    prev: "الصفحة اللي قبل",
    next: "الصفحة اللي بعد",
    perPage: "في الصفحة",
  },
  {
    pagesOf: (label: string) => `${label} pages`,
    range: (from: string, to: string, total: string) => `${from}–${to} of ${total}`,
    prev: "Previous page",
    next: "Next page",
    perPage: "Per page",
  },
);
