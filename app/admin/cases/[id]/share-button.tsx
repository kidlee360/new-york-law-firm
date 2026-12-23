import ActionButton from './action-button';
import { setShared } from './form/actions';

export function ShareButton({ caseId, table, id, shared }: { caseId: string; table: 'notes' | 'documents'; id: string; shared: boolean }) {
  return (
    <ActionButton action={setShared.bind(null, caseId, table, id, !shared)} loadingText="Saving..."
      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
      {shared ? 'Shared with client (undo)' : 'Share with client'}
    </ActionButton>
  );
}
