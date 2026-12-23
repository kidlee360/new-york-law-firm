import { useEffect, useState } from "react";
import { nameOf, type Person } from "@/lib/intake";
import { checkConflicts, type ConflictMatch } from "../queries";

export type Conflicts = { status: "idle" | "checking" | "done" | "failed"; matches: ConflictMatch[]; retry: () => void };

/** Checks one person against the firm's cases whenever their full name changes. */
export function useConflicts(person: Person): Conflicts {
  const name = person.first_name.trim() && person.last_name.trim() ? nameOf(person) : "";
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; matches: ConflictMatch[] | null }>({ key: "", matches: [] });
  const key = `${attempt}:${name}`;

  useEffect(() => {
    if (!name) return;
    let current = true;
    const timer = setTimeout(async () => {
      const matches = await checkConflicts(name).catch(() => null);
      if (current) setResult({ key, matches });
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [name, key]);

  const retry = () => setAttempt((n) => n + 1);
  if (!name) return { status: "idle", matches: [], retry };
  if (result.key !== key) return { status: "checking", matches: [], retry };
  return { status: result.matches ? "done" : "failed", matches: result.matches ?? [], retry };
}
