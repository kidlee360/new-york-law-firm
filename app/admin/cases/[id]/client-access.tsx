'use client'

import { useActionState } from 'react';
import { InviteLink } from '@/components/invite-link';
import { inviteClient } from './form/actions';

export function ClientAccess({ caseId, partyId, email, linked }: {
  caseId: string; partyId: string; email: string | null; linked: boolean;
}) {
  const [result, action, pending] = useActionState(inviteClient.bind(null, caseId, partyId), null);
  if (linked) {
    return <p className="text-sm text-slate-600 dark:text-slate-300">The client can sign in and see this case, plus any notes and documents you share.</p>;
  }
  return (
    <form action={action} className="space-y-3">
      <p className="text-sm text-slate-600 dark:text-slate-300">Not connected yet. Invite the client to give them access to the portal.</p>
      <input key={email} name="client_email" type="email" required defaultValue={email ?? ''} placeholder="client@example.com" aria-label="Client email"
        className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg px-3 py-2 text-sm" />
      <button disabled={pending} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-60">
        {pending ? 'Inviting...' : 'Invite client'}
      </button>
      <InviteLink result={result} />
    </form>
  );
}
