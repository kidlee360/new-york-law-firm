'use client'

import { useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

interface ActionButtonProps {
  action: (form: FormData) => void | Promise<void>;
  children: React.ReactNode;
  className?: string;
  loadingText?: string;
  confirmMessage?: string;
  label?: string;
  /** Fields to empty once the action succeeds, e.g. the note that was just posted. */
  clears?: string[];
}

/**
 * Runs one action from inside the case form without submitting or resetting it, so
 * unsaved edits elsewhere on the page survive.
 */
export default function ActionButton({ action, children, className, loadingText, confirmMessage, label, clears = [] }: ActionButtonProps) {
  const [pending, startTransition] = useTransition();

  const run = (form: HTMLFormElement | null) => {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    startTransition(async () => {
      try {
        await action(form ? new FormData(form) : new FormData());
        for (const name of clears) {
          const field = form?.elements.namedItem(name);
          if (field instanceof HTMLInputElement && field.type === 'checkbox') field.checked = false;
          else if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = '';
        }
      } catch (error) {
        unstable_rethrow(error); // lets redirects through
        toast.error("That didn't work. Please try again, or reload the page.");
      }
    });
  };

  return (
    <button type="button" className={className} aria-label={label} disabled={pending} onClick={(e) => run(e.currentTarget.form)}>
      {pending ? <><Loader2 className="h-4 w-4 animate-spin" />{loadingText && ` ${loadingText}`}</> : children}
    </button>
  );
}
