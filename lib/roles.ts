export const STAFF_ROLES = ["admin", "attorney", "paralegal"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type Role = StaffRole | "client";

export const isStaffRole = (role?: string | null): role is StaffRole =>
  STAFF_ROLES.includes(role as StaffRole);

/** The first page each role lands on after signing in. */
export const homePathFor = (role?: string | null) =>
  isStaffRole(role) ? "/admin/dashboard" : "/client/portal";
