/** One section of the admin dictionary: Arabic and English side by side, English checked against the Arabic shape. */
export function section<T>(ar: T, en: T): { ar: T; en: T } {
  return { ar, en };
}
