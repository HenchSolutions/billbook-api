export function inferIanaTimeZoneFromCountry(country: string | null | undefined): string {
  const c = (country ?? "").trim().toLowerCase();
  // Explicit non-India country → UTC. Unset or India → IST (product default).
  if (c !== "" && c !== "india" && c !== "in") return "UTC";
  return "Asia/Kolkata";
}

export function formatIsoDateInTimeZone(d: Date, iana: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: iana,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  if (!y || !m || !day) return d.toISOString().slice(0, 10);
  return `${y}-${m}-${day}`;
}

export function formatChartMonthLabel(yyyyMm: string): string {
  const [yStr, mStr] = yyyyMm.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return yyyyMm;
  const labels = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${labels[m - 1]} ${y}`;
}
