import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/roles";

/** Sends each person to the right first page for their role. */
export async function GET() {
  const user = await getCurrentUser();
  redirect(user ? homePathFor(user.role) : "/auth/login");
}
