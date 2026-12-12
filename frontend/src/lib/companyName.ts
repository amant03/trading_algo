/** Trim legal suffixes so a company name fits one dashboard row. */
export function shortCompanyName(name: string | null | undefined): string {
  if (!name) return '';
  return name
    .replace(/\s+\([^)]*\)/g, '')
    .replace(/\b(private|pvt\.?|limited|ltd\.?|incorporated|inc\.?|corporation|corp\.?)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.-])/g, '$1')
    .trim();
}
