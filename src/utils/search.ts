/**
 * Escape LIKE/ILIKE special characters (%, _, \) so user input is treated literally.
 * Use before building SQL LIKE patterns to avoid injection and accidental wildcard matches.
 */
export function escapeLike(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

/**
 * Build a case-insensitive LIKE pattern for partial match (e.g. "%term%").
 */
export function likePattern(term: string): string {
  return `%${escapeLike(term)}%`;
}
