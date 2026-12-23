/**
 * True when the record doesn't exist, isn't visible to this user, or the address is
 * malformed. Anything else is a real failure and should reach the error page.
 */
export const isNotFound = (error: { code?: string } | null) =>
  error?.code === "PGRST116" || error?.code === "22P02";
