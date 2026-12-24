import type { Metadata } from 'next';
import { Trash2 } from 'lucide-react';
import { SelectField, TextField } from '@/components/fields';
import { figuresOf, fullName, sidesOf, type Party } from '@/lib/case';
import { CLIENT_ROLES } from '@/lib/intake';
import ActionButton from '../action-button';
import { ClientAccess } from '../client-access';
import { getCase, type CaseProps } from '../data';
import { addChild, deleteChild, saveChildren, savePerson } from '../form/actions';
import { SaveForm } from '../save-form';
import { AddPanel, Empty, Section } from '../section';

export const metadata: Metadata = { title: 'People' };

const PersonFields = ({ p }: { p: Party }) => (
  <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
    <TextField label="First name" name="first_name" defaultValue={p.first_name} required className="sm:col-span-3" />
    <TextField label="Last name" name="last_name" defaultValue={p.last_name} required className="sm:col-span-3" />
    <TextField label="Email" name="email" type="email" defaultValue={p.email} className="sm:col-span-3" />
    <TextField label="Phone" name="phone" type="tel" defaultValue={p.phone} className="sm:col-span-3" />
    <TextField label="Street address" name="address_line_1" defaultValue={p.address_line_1} className="sm:col-span-4" />
    <TextField label="Apt or suite" name="address_line_2" defaultValue={p.address_line_2} className="sm:col-span-2" />
    <TextField label="City" name="city" defaultValue={p.city} className="sm:col-span-3" />
    <TextField label="State" name="state" defaultValue={p.state} className="sm:col-span-1" />
    <TextField label="ZIP code" name="zip_code" defaultValue={p.zip_code} className="sm:col-span-2" />
  </div>
);

export default async function CasePeople({ params }: CaseProps) {
  const { id } = await params;
  const { user, caseData: { parties, children, ...caseData } } = await getCase(id);
  const { client, spouse, clientRole } = sidesOf(parties);
  const { liveWith } = figuresOf({ ...caseData, parties, children });

  return (
    <div className="space-y-8">
      {client ? (
        <Section title="Client">
          <SaveForm action={savePerson.bind(null, id, client.id)}>
            <SelectField label="The client is the" name="client_role" defaultValue={clientRole} options={CLIENT_ROLES} className="sm:max-w-xs"
              hint="Changing this also changes the spouse's side and the deadlines." />
            <PersonFields p={client} />
          </SaveForm>
        </Section>
      ) : <Section title="Client"><Empty>This case has no client on file.</Empty></Section>}

      {client && (
        <Section title="Client portal access">
          <ClientAccess caseId={id} partyId={client.id} email={client.email} linked={Boolean(client.user_id)} isAdmin={user.role === 'admin'} />
        </Section>
      )}

      {spouse && (
        <Section title="Spouse">
          <SaveForm action={savePerson.bind(null, id, spouse.id)}><PersonFields p={spouse} /></SaveForm>
        </Section>
      )}

      <Section title="Children">
        {children.length ? (
          <SaveForm action={saveChildren.bind(null, id)}>
            {children.map((c) => (
              <fieldset key={c.id} className="grid grid-cols-1 sm:grid-cols-[1fr_11rem_auto_auto] sm:items-end gap-4">
                <legend className="sr-only">{c.full_name}</legend>
                <TextField label="Child's full name" name={`children[${c.id}][full_name]`} defaultValue={c.full_name} required />
                <TextField label="Date of birth" name={`children[${c.id}][dob]`} type="date" defaultValue={c.dob} required />
                <label className="flex h-9 items-center gap-2 text-sm">
                  <input type="checkbox" name={`children[${c.id}][child_support_subject]`} defaultChecked={c.child_support_subject !== false} />
                  In child support
                </label>
                <ActionButton action={deleteChild.bind(null, id, c.id)} confirmMessage={`Remove ${c.full_name} from this case?`} label={`Remove ${c.full_name}`}
                  className="flex h-9 w-9 items-center justify-center text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></ActionButton>
              </fieldset>
            ))}
            <SelectField label="Who do the children mainly live with?" name="live_with" defaultValue={liveWith} className="sm:max-w-xs"
              options={{ '': 'Not entered', client: fullName(client), spouse: fullName(spouse) }} />
          </SaveForm>
        ) : <Empty>No children on this case.</Empty>}
        <AddPanel title="Add a child">
          <SaveForm action={addChild.bind(null, id)} button="Add child" saved="Child added.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <TextField label="Child's full name" name="full_name" required />
              <TextField label="Date of birth" name="dob" type="date" required />
            </div>
          </SaveForm>
        </AddPanel>
      </Section>
    </div>
  );
}
