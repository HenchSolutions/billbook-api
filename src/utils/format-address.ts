/**
 * Single-line address for PDFs and display (street → country).
 * Omits country when it is "India" (common default).
 */
export function buildFormattedAddress(entity: {
  street?: string | null;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
}): string {
  const parts: string[] = [];
  if (entity.street) parts.push(entity.street);
  if (entity.area) parts.push(entity.area);
  if (entity.city) parts.push(entity.city);
  if (entity.state) parts.push(entity.state);
  if (entity.pincode) parts.push(entity.pincode);
  if (entity.country && entity.country !== "India") parts.push(entity.country);
  return parts.length > 0 ? parts.join(", ") : "";
}
