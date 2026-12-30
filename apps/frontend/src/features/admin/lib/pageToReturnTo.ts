export type LoadedPage = { rowCount: number; total: number; page: number; pageSize: number }

/**
 * The last page with rows when this one is past the end (the last row of the last page acted
 * on, an old link `?strana=9`): it would look like an empty list, without „Předchozí“.
 */
export function pageToReturnTo({ rowCount, total, page, pageSize }: LoadedPage) {
  if (rowCount > 0 || page <= 1) return undefined
  return Math.max(1, Math.ceil(total / pageSize))
}
