import { homePathFor, isStaffRole, type Role } from "@/lib/roles";

export type MenuItem = { label: string; href: string; /** Other pages that belong under this item. */ also?: string };

/** The main menu for each role. New sections get added here. */
export function menuFor(role: Role): MenuItem[] {
  if (!isStaffRole(role)) return [{ label: "My cases", href: homePathFor(role), also: "/client/cases" }];
  const items: MenuItem[] = [
    { label: "Cases", href: homePathFor(role), also: "/admin/cases" },
    { label: "New case", href: "/admin/newCaseSheet" },
  ];
  if (role === "admin") items.push({ label: "Staff", href: "/admin/staff" });
  return items;
}

const within = (path: string, section: string) => path === section || path.startsWith(`${section}/`);

export const isCurrent = (item: MenuItem, path: string) =>
  within(path, item.href) || (item.also !== undefined && within(path, item.also));
