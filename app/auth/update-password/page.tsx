import { Suspense } from "react";
import { UpdatePasswordForm } from "@/components/update-password-form";
import { createClient } from "@/lib/supabase/server";

/** Says whose password this is, in case someone else is signed in on this browser. */
async function Form() {
  const { data: { user } } = await (await createClient()).auth.getUser();
  return <UpdatePasswordForm email={user?.email} />;
}

export default function Page() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <Suspense fallback={null}><Form /></Suspense>
      </div>
    </div>
  );
}
