"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Button } from "@/components/ui/button";
import { findProblems, nameOf, STEPS, toNewCase, type Intake, type Step } from "@/lib/intake";
import { cn } from "@/lib/utils";
import { createCase } from "../queries";
import { ConflictNotice } from "./conflict-notice";
import { ChildrenStep, FilingStep, FinancesStep, PersonStep, ReviewStep, type Change } from "./steps";
import { useConflicts } from "./use-conflicts";
import { useDraft, type SaveState } from "./use-draft";

const TITLES: Record<Step, [menu: string, heading: string]> = {
  client: ["Client", "Who is the client?"],
  spouse: ["Spouse", "Who is the other spouse?"],
  children: ["Children", "Are there children of the marriage?"],
  finances: ["Finances", "Income and assets"],
  filing: ["Filing", "Grounds and filing date"],
  review: ["Review", "Check everything, then open the case"],
};

// Keep these to one line on a phone. Tapping a button triggers a save, and if the text
// changes height mid-tap the page moves and the tap is lost.
const SAVE_TEXT: Record<SaveState, string> = {
  new: "Saves as you go",
  saving: "Saving draft...",
  saved: "Draft saved",
  failed: "Draft not saved.",
};

export function IntakeWizard({ id, saved, canClearConflicts }: { id: string; saved: Intake | null; canClearConflicts: boolean }) {
  const router = useRouter();
  const { intake, setIntake, state, flush, close } = useDraft(id, saved);
  const conflicts = { client: useConflicts(intake.client), spouse: useConflicts(intake.spouse) };
  const [showProblems, setShowProblems] = useState(false);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState("");
  const [clearedFor, setClearedFor] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  const { step } = intake;
  const index = STEPS.indexOf(step);
  const problems = findProblems(intake);
  const visible = step === "review" ? problems : showProblems ? problems.filter((p) => p.step === step) : [];

  // Clearing a conflict applies to these exact names, so changing one undoes it.
  const names = JSON.stringify([nameOf(intake.client), nameOf(intake.spouse)]);
  const checks = Object.values(conflicts);
  const hasMatch = checks.some((c) => c.matches.length > 0);
  const cleared = clearedFor === names;
  const canOpen = !opening && !problems.length && checks.every((c) => c.status === "done") && (!hasMatch || (canClearConflicts && cleared));

  const change: Change = (changes) => setIntake((prev) => ({ ...prev, ...changes }));
  const goTo = (next: Step) => {
    change({ step: next });
    setShowProblems(false);
    setOpenError("");
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  };

  const next = () => {
    if (problems.some((p) => p.step === step)) return setShowProblems(true);
    goTo(STEPS[index + 1]);
  };

  const openCase = async () => {
    setOpening(true);
    setOpenError("");
    await flush();
    close(true);
    const result = await createCase({ ...toNewCase(intake), conflict_reviewed: hasMatch && cleared, draft_id: id })
      .catch(() => ({ ok: false as const, message: "We couldn't confirm the case was opened. Check the Cases page before trying again." }));
    if (!result.ok) {
      close(false);
      setOpenError(result.message);
      return setOpening(false);
    }
    toast.success(`Case ${result.caseNumber} created.`);
    toast.warning("Action required: Automatic Orders", {
      description: intake.client_role === "defendant"
        ? "Under NY DRL §236, the client is bound by the Automatic Orders from the day they were served. Make sure they have read the notice."
        : "Under NY DRL §236, the plaintiff is bound by the Automatic Orders on filing. Serve the notice on the defendant with the summons.",
      duration: 10000,
    });
    router.replace(`/admin/cases/${result.id}`);
  };

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <header className="space-y-2">
        <Breadcrumbs trail={[{ label: "Cases", href: "/admin/dashboard" }, { label: "New case" }]} />
        <h1 className="text-3xl font-bold tracking-tight">{nameOf(intake.client) ? `New case: ${nameOf(intake.client)}` : "New case"}</h1>
        <p role="status" className={cn("text-sm", state === "failed" ? "text-red-600 dark:text-red-400" : "text-slate-500 dark:text-slate-400")}>
          {SAVE_TEXT[state]}{" "}
          {state === "failed" && <button type="button" onClick={() => void flush()} className="font-medium underline">Try again</button>}
        </p>
      </header>

      <nav aria-label="Intake steps">
        <ol className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button type="button" onClick={() => goTo(s)} aria-current={s === step ? "step" : undefined} disabled={opening}
                className={cn("w-full border-t-4 pt-2 text-left text-sm font-medium transition-colors",
                  i <= index ? "border-blue-600" : "border-slate-200 dark:border-slate-800 hover:border-slate-300",
                  s === step ? "text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white")}>
                {i + 1}. {TITLES[s][0]}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <form noValidate onSubmit={(e) => { e.preventDefault(); if (step !== "review") next(); }} onBlur={() => void flush()}
        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="p-6 space-y-6">
          <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">{TITLES[step][1]}</h2>

          {(step === "client" || step === "spouse") && (
            <>
              <PersonStep key={step} side={step} intake={intake} change={change} />
              <ConflictNotice name={nameOf(intake[step])} conflicts={conflicts[step]} />
            </>
          )}
          {step === "children" && <ChildrenStep intake={intake} change={change} />}
          {step === "finances" && <FinancesStep intake={intake} change={change} />}
          {step === "filing" && <FilingStep intake={intake} change={change} />}
          {step === "review" && (
            <>
              <ReviewStep intake={intake} goTo={goTo} />
              <ConflictNotice name={nameOf(intake.client)} conflicts={conflicts.client} />
              <ConflictNotice name={nameOf(intake.spouse)} conflicts={conflicts.spouse} />
              {hasMatch && (canClearConflicts ? (
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={cleared} onChange={(e) => setClearedFor(e.target.checked ? names : "")} />
                  An attorney has reviewed this and cleared it
                </label>
              ) : (
                <p className="text-sm font-medium">An admin needs to finish this one. The draft is saved, and they can open it from their Cases page.</p>
              ))}
            </>
          )}

          {visible.length > 0 && (
            <ul role="alert" className="space-y-1 text-sm text-red-600 dark:text-red-400">
              {visible.map((p) => (
                <li key={p.message}>
                  {p.message}{" "}
                  {step === "review" && <button type="button" onClick={() => { goTo(p.step); setShowProblems(true); }} className="font-medium underline">Go to {TITLES[p.step][0]}</button>}
                </li>
              ))}
            </ul>
          )}
          {openError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{openError}</p>}
        </div>

        <div className="flex justify-between gap-3 border-t border-slate-200 dark:border-slate-800 px-6 py-4">
          <Button type="button" variant="outline" disabled={index === 0 || opening} onClick={() => goTo(STEPS[index - 1])}>Back</Button>
          {step === "review"
            ? <Button key="open" type="button" disabled={!canOpen} onClick={openCase}>{opening ? "Opening..." : "Open case"}</Button>
            : <Button key="next" type="submit">Continue</Button>}
        </div>
      </form>
    </main>
  );
}
