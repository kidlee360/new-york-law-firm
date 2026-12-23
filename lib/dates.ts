// "2026-05-10" is a calendar day, not a moment in time. new Date("2026-05-10") means
// midnight in London, which is still May 9 in New York, so work in UTC throughout.

const SERVICE_DAYS = 120; // CPLR 306-b

/** Blank if the day isn't a real date. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const calculateServiceDeadline = (dateFiled: string) => addDays(dateFiled, SERVICE_DAYS);

/** CPLR 320, 3012: 20 days if handed over in New York, otherwise 30. The database sets the real deadline. */
export const calculateResponseDeadline = (dateServed: string, method: string) =>
  addDays(dateServed, method === "other" ? 30 : 20);

export const todayInNewYork = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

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
