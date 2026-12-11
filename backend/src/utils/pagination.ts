/**
 * Parse `page` / `limit` query params into safe integers.
 * Invalid, negative or missing values fall back to defaults, and `limit` is
 * capped so a client can't request the whole table in one call.
 */
export function parsePagination(
  query: { page?: unknown; limit?: unknown },
  { defaultLimit = 20, maxLimit = 100 } = {}
): { page: number; limit: number } {
  const toInt = (v: unknown) => {
    const n = parseInt(String(v ?? ''), 10);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  return {
    page: toInt(query.page) ?? 1,
    limit: Math.min(toInt(query.limit) ?? defaultLimit, maxLimit),
  };
}
