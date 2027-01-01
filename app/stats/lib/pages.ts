/** The page numbers to offer: the first, the last and those around the current one. `null` stands for a gap. */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  const shown = [...new Set([1, page - 1, page, page + 1, pages])].filter(item => item >= 1 && item <= pages).sort((a, b) => a - b);
  return shown.flatMap((item, index) => {
    const skipped = index ? item - shown[index - 1] - 1 : 0;
    // A gap of one page is better filled with that page.
    return skipped === 0 ? [item] : skipped === 1 ? [item - 1, item] : [null, item];
  });
}
