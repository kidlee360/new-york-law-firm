import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SELECT = "h-9 w-full rounded-md border border-input bg-white dark:bg-slate-900 px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

type Common = { label: string; value: string; onChange: (value: string) => void; className?: string };

export function TextField({ label, value, onChange, className, hint, ...input }: Common & { hint?: string }
  & Pick<React.ComponentProps<"input">, "type" | "inputMode" | "placeholder" | "autoComplete" | "max">) {
  const id = useId();
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" className="mt-1.5" aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}

export const MoneyField = (props: Common & { hint?: string }) => <TextField inputMode="decimal" placeholder="$0" {...props} />;

export function SelectField({ label, value, onChange, className, options }: Common & { options: Record<string, string> }) {
  const id = useId();
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${SELECT} mt-1.5`}>
        {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>
  );
}
