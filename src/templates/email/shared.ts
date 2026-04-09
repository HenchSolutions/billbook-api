/** Shared helpers for all HTML email bodies (Billbook transactional mail). */

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function currentYear(): number {
  return new Date().getFullYear();
}
