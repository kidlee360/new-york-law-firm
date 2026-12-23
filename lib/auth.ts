import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isNotFound } from "@/lib/supabase/errors";
import { homePathFor, isStaffRole, type Role } from "@/lib/roles";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string | null;
  role: Role;
};

/** The signed-in, active user, or null. Throws if that can't be checked, so an outage isn't mistaken for being signed out. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (isAuthRetryableFetchError(userError)) throw userError;
  if (!user) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", user.id)
    .single();
  if (error && !isNotFound(error)) throw error;
  if (!profile?.is_active) return null;

  return { id: user.id, email: user.email ?? "", fullName: profile.full_name, role: profile.role };
}

// These decide which pages people see. The database enforces the same rules on
// the data itself (see supabase/migrations), so a missed check here can't leak it.
export async function requireStaff() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));
  return user;
}

export async function requireAdmin() {
  const user = await requireStaff();
  if (user.role !== "admin") redirect("/admin/dashboard");
  return user;
}

export async function requireClient() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  if (user.role !== "client") redirect(homePathFor(user.role));
  return user;
}
