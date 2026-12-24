'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { Result } from './form/actions';

/** Compares what's in each field with what the page was given. */
function hasEdits(form: HTMLFormElement | null) {
  return [...(form?.elements ?? [])].some((f) =>
    f instanceof HTMLSelectElement ? [...f.options].some((o) => o.selected !== o.defaultSelected)
    : f instanceof HTMLInputElement && f.type === 'checkbox' ? f.checked !== f.defaultChecked
    : (f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement) && f.value !== f.defaultValue);
}

/**
 * A form that saves one section. Edits stay put if saving fails, and it asks before
 * they are lost by leaving the page.
 */
export function SaveForm({ action, children, button = 'Save changes', saved = 'Saved.' }: {
  action: (form: FormData) => Promise<Result | void>; children: React.ReactNode; button?: string; saved?: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const succeeded = useRef(false);
  const [edited, setEdited] = useState(false);
  const [pending, startTransition] = useTransition();
  const update = useCallback(() => setEdited(hasEdits(form.current)), []);

  // Once the saved values are on the page, let the fields fall back to them.
  useEffect(() => {
    if (!pending && succeeded.current) {
      succeeded.current = false;
      form.current?.reset();
    }
    update();
  }, [pending, children, update]);

  useEffect(() => {
    if (!edited) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const follow = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.('a[href]');
      if (!link || link.hasAttribute('download') || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (window.confirm('Leave without saving your changes?')) form.current?.reset();
      else { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', follow, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', follow, true);
    };
  }, [edited]);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(async () => {
      try {
        const result = await action(data);
        if (result?.error) { toast.error(result.error); return; }
        succeeded.current = true;
        toast.success(result?.notice ?? saved);
        if (result?.warning) toast.warning(result.warning, { duration: 15000 });
      } catch (error) {
        unstable_rethrow(error);
        toast.error("That couldn't be saved. Your changes are still here, so please try again.");
      }
    });
  };

  return (
    <form ref={form} onSubmit={submit} onChange={update} className="space-y-4">
      <div inert={pending} className="space-y-4">{children}</div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={!edited || pending}>{pending ? 'Saving...' : button}</Button>
        {edited && !pending && <span className="text-xs text-amber-700 dark:text-amber-400">Not saved yet</span>}
      </div>
    </form>
  );
}
