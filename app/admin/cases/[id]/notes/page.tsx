import type { Metadata } from 'next';
import { formatTimestamp } from '@/lib/dates';
import { getCase, type CaseProps } from '../data';
import { addNote } from '../form/actions';
import { SaveForm } from '../save-form';
import { Empty, Section } from '../section';
import { ShareButton } from '../share-button';

export const metadata: Metadata = { title: 'Notes' };

type Note = { id: string; content: string; created_at: string; visibility: string; profiles: { full_name: string | null } | null };

export default async function CaseNotes({ params }: CaseProps) {
  const { id } = await params;
  const { supabase } = await getCase(id);
  const { data: notes, error } = await supabase.from('notes')
    .select('id, content, created_at, visibility, profiles:user_id (full_name)').eq('case_id', id)
    .order('created_at', { ascending: false }).overrideTypes<Note[], { merge: false }>();
  if (error) throw error;

  return (
    <Section title="Notes">
      <SaveForm action={addNote.bind(null, id)} button="Post note" saved="Note posted.">
        <textarea name="note_content" required aria-label="New note" placeholder="Add a case update or strategy note..."
          className="w-full min-h-24 rounded-md border border-input bg-white dark:bg-slate-900 p-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="note_shared" /> Share with client</label>
      </SaveForm>
      {!notes.length && <Empty>No notes yet.</Empty>}
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {notes.map((n) => (
          <li key={n.id} className="py-4 space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">{n.profiles?.full_name || 'Staff'} · {formatTimestamp(n.created_at)}</p>
            <p className="text-sm whitespace-pre-wrap break-words">{n.content}</p>
            <ShareButton caseId={id} table="notes" id={n.id} shared={n.visibility === 'shared'} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
