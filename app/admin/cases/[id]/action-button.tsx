'use client'

import { useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Result } from './form/actions';

interface ActionButtonProps {
  action: () => Promise<Result | void>;
  children: React.ReactNode;
  className?: string;
  loadingText?: string;
  confirmMessage?: string;
  label?: string;
}

/** Runs one action. It never submits or resets a form, so unsaved edits nearby survive. */
export default function ActionButton({ action, children, className, loadingText, confirmMessage, label }: ActionButtonProps) {
  const [pending, startTransition] = useTransition();

  const run = () => {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    startTransition(async () => {
      try {
        const result = await action();
        if (result?.error) toast.error(result.error);
        if (result?.warning) toast.warning(result.warning);
        if (result?.notice) toast.success(result.notice);
      } catch (error) {
        unstable_rethrow(error); // lets redirects through
        toast.error("That didn't work. Please try again, or reload the page.");
      }
    });
  };

  return (
    <button type="button" className={className} aria-label={label} disabled={pending} onClick={run}>
      {pending ? <><Loader2 className="h-4 w-4 animate-spin" />{loadingText && ` ${loadingText}`}</> : children}
    </button>
  );
}
