import { useCallback, useEffect, useRef, useState } from "react";
import { isBlank, readIntake, type Intake } from "@/lib/intake";
import { saveDraft } from "../queries";

export type SaveState = "new" | "saving" | "saved" | "failed";

/** Holds the intake and saves it shortly after each change, one save at a time. */
export function useDraft(id: string, saved: Intake | null) {
  const [intake, setIntake] = useState(() => saved ?? readIntake({}));
  const [state, setState] = useState<SaveState>(saved ? "saved" : "new");
  const latest = useRef(intake);
  const lastSaved = useRef(saved ? JSON.stringify(saved) : "");
  const running = useRef<Promise<void> | null>(null);
  const closed = useRef(false);

  const isDirty = () => !closed.current && JSON.stringify(latest.current) !== lastSaved.current
    && (lastSaved.current !== "" || !isBlank(latest.current));

  /** Saves until nothing is outstanding. Safe to call at any time. */
  const flush = useCallback(() => {
    running.current ??= (async () => {
      while (isDirty()) {
        const sending = latest.current;
        setState("saving");
        if (!(await saveDraft(id, sending).catch(() => false))) return setState("failed");
        lastSaved.current = JSON.stringify(sending);
        setState("saved");
      }
    })().finally(() => { running.current = null; });
    return running.current;
  }, [id]);

  useEffect(() => {
    latest.current = intake;
    if (!isDirty()) return;
    const timer = setTimeout(flush, 800);
    return () => clearTimeout(timer);
  }, [intake, flush]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (isDirty()) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); void flush(); };
  }, [flush]);

  /** Stops saving, so a draft isn't recreated after its case is opened. */
  const close = useCallback((value: boolean) => { closed.current = value; }, []);

  return { intake, setIntake, state, flush, close };
}
