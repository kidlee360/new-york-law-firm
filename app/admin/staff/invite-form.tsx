"use client";

import { useActionState } from "react";
import { InviteLink } from "@/components/invite-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inviteStaff } from "./actions";

export function InviteStaffForm() {
  const [result, action, pending] = useActionState(inviteStaff, null);
  return (
    <form action={action} className="space-y-4">
      <div className="grid sm:grid-cols-4 gap-4 items-end">
        <div className="grid gap-2"><Label htmlFor="full_name">Full name</Label><Input id="full_name" name="full_name" required /></div>
        <div className="grid gap-2"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required /></div>
        <div className="grid gap-2">
          <Label htmlFor="role">Role</Label>
          <select id="role" name="role" defaultValue="attorney" className="h-9 rounded-md border border-input bg-transparent dark:bg-slate-800 px-3 text-sm">
            <option value="attorney">Attorney</option>
            <option value="paralegal">Paralegal</option>
            <option value="admin">Admin (sees every case)</option>
          </select>
        </div>
        <Button type="submit" disabled={pending}>{pending ? "Inviting..." : "Invite"}</Button>
      </div>
      <InviteLink result={result} />
    </form>
  );
}
