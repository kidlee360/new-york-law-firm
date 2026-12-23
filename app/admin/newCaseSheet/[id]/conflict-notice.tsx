import { AlertTriangle, CircleCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { Conflicts } from "./use-conflicts";

const RED = "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900";

export function ConflictNotice({ name, conflicts: { status, matches, retry } }: { name: string; conflicts: Conflicts }) {
  if (status === "idle") return null;
  if (status === "checking") return <p role="status" className="text-sm text-slate-500">Checking {name} for conflicts...</p>;
  if (status === "failed") {
    return (
      <Alert variant="destructive" className={RED}>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          <strong>The conflict check for {name} didn&apos;t run.</strong> Don&apos;t treat this as &quot;no conflict&quot;.{" "}
          <button type="button" onClick={retry} className="font-medium underline">Check again</button>
        </AlertDescription>
      </Alert>
    );
  }
  if (!matches.length) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
        <CircleCheck className="h-4 w-4" /> No conflict found for {name} in the firm&apos;s cases.
      </p>
    );
  }
  const hidden = matches.filter((m) => !m.case_id).length;
  return (
    <Alert variant="destructive" className={RED}>
      <AlertTriangle className="h-4 w-4" />
      <AlertDescription>
        <strong>Possible conflict of interest: {name}</strong>
        <ul className="list-disc pl-5 mt-2">
          {matches.filter((m) => m.case_id).map((m, i) => (
            <li key={i}>{m.full_name} was the {m.was_client ? "client" : "opposing spouse"} in case {m.case_number}.</li>
          ))}
          {hidden > 0 && <li>{hidden} match{hidden > 1 ? "es" : ""} in cases you aren&apos;t assigned to. Ask an admin to check.</li>}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
