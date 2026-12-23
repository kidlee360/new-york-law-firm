// "2026-05-10" is a calendar day, not a moment in time. new Date("2026-05-10") means
// midnight in London, which is still May 9 in New York, so work in UTC throughout.

const SERVICE_DAYS = 120; // CPLR 306-b

export function calculateServiceDeadline(dateFiled: string): string {
  const date = new Date(`${dateFiled}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + SERVICE_DAYS);
  return date.toISOString().slice(0, 10);
}

export function formatDay(day: string, month: "long" | "short" = "short"): string {
  return new Date(`${day.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC", month, day: "numeric", year: "numeric",
  });
}

/** For real timestamps such as created_at. */
export const formatTimestamp = (value: string) =>
  new Date(value).toLocaleString("en-US", {
    timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short",
  });
