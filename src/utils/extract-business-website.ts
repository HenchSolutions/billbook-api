/**
 * Reads a website URL from `businesses.extra_details` JSON array of `{ key, value }`.
 * Matches common keys so invoice footers can use live data instead of template placeholders.
 */
export function extractWebsiteFromExtraDetails(
  extraDetailsJson: string | null | undefined
): string {
  if (!extraDetailsJson?.trim()) return "";
  try {
    const parsed = JSON.parse(extraDetailsJson);
    if (!Array.isArray(parsed)) return "";
    for (const row of parsed) {
      if (!row || typeof row !== "object") continue;
      const key = String((row as { key?: unknown }).key ?? "")
        .trim()
        .toLowerCase();
      const value = String((row as { value?: unknown }).value ?? "").trim();
      if (!value) continue;
      if (
        key === "website" ||
        key === "web site" ||
        key === "website url" ||
        key === "company website" ||
        key === "business website" ||
        key.includes("website")
      ) {
        return value;
      }
    }
  } catch {
    return "";
  }
  return "";
}
