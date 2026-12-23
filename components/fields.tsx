import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SELECT = "h-9 w-full rounded-md border border-input bg-white dark:bg-slate-900 px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

/** Give value and onChange to control a field from the page, or a name to submit it with a form. */
type Common = { label: string; className?: string } & (
  | { value: string; onChange: (value: string) => void }
  | { name: string; defaultValue?: string | number | null }
);

function bind(props: Common) {
  if ("onChange" in props) {
    const { value, onChange } = props;
    return { key: "", field: { value, onChange: (e: { target: { value: string } }) => onChange(e.target.value) } };
  }
  const saved = String(props.defaultValue ?? "");
  // The key makes a field show a newly saved value.
  return { key: saved, field: { name: props.name, defaultValue: saved } };
}

type InputProps = Pick<React.ComponentProps<"input">, "type" | "inputMode" | "placeholder" | "max" | "required">;

export function TextField({ label, className, hint, type, inputMode, placeholder, max, required, ...props }: Common & InputProps & { hint?: string }) {
  const id = useId();
  const { key, field } = bind({ label, ...props } as Common);
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <Input key={key} id={id} autoComplete="off" className="mt-1.5" aria-describedby={hint ? `${id}-hint` : undefined}
        {...{ type, inputMode, placeholder, max, required }} {...field} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}

export const MoneyField = (props: Common & { hint?: string }) => <TextField inputMode="decimal" placeholder="$0" {...props} />;

export function SelectField({ label, className, options, hint, ...props }: Common & { options: Record<string, string>; hint?: string }) {
  const id = useId();
  const { key, field } = bind({ label, ...props } as Common);
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <select key={key} id={id} className={`${SELECT} mt-1.5`} aria-describedby={hint ? `${id}-hint` : undefined} {...field}>
        {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}
