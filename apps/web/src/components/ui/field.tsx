"use client";
import { CaretDown, WarningCircle } from "@phosphor-icons/react";
import { createContext, useContext, useId } from "react";
import { cn } from "@/lib/cn";

// 44px everywhere, page-colour fill so it reads as a well on a surface panel (DESIGN.md 6).
const control =
  "block w-full rounded-control border border-line-strong bg-paper px-3.5 text-base text-ink placeholder:text-ink-2 " +
  "transition-colors duration-120 ease-snap hover:border-ink-2 focus-visible:border-accent " +
  "aria-[invalid=true]:border-danger disabled:opacity-50";

/**
 * FormField hands id / required / aria-* to its control through context instead of cloning the
 * child, so it also works when a server component passes the control (RSC children are opaque).
 */
type FieldProps = { id: string; required?: boolean; "aria-invalid"?: true; "aria-describedby"?: string };
const FieldContext = createContext<FieldProps | null>(null);
/** Field props first, the control's own props win (e.g. an explicit `required={false}`). */
const useFieldProps = () => useContext(FieldContext) ?? {};

/** `icon`: a Phosphor icon element (e.g. `<MagnifyingGlass />`) shown inside the left edge; an element, not a component, so server components can pass it. */
export function Input({ className, icon, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { icon?: React.ReactNode }) {
  // pl-10 after the control's px-3.5: Tailwind v4 orders padding-left after padding-inline (same as Select's pr-10).
  const input = <input className={cn(control, "h-11", icon ? "pl-10" : undefined, className)} {...useFieldProps()} {...rest} />;
  if (!icon) return input;
  return (
    <span className="relative block">
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 flex -translate-y-1/2 text-ink-2 [&>svg]:size-5">
        {icon}
      </span>
      {input}
    </span>
  );
}

export function Textarea({ className, rows = 4, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={cn(control, "py-2.5 leading-[1.7]", className)} {...useFieldProps()} {...rest} />;
}

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const field = useFieldProps();
  return (
    <div className="relative">
      <select className={cn(control, "h-11 appearance-none pr-10", className)} {...field} {...rest}>
        {children}
      </select>
      <CaretDown aria-hidden size={18} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-2" />
    </div>
  );
}

type FormFieldProps = {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  /** Set when the control is not Input/Select/Textarea: put the same id on that control yourself. */
  id?: string;
  /** One control (Input/Select/Textarea): id, required, aria-describedby and aria-invalid reach it via context. */
  children: React.ReactNode;
};

export function FormField({ label, hint, error, required, className, id: ownId, children }: FormFieldProps) {
  const auto = useId();
  const id = ownId ?? auto;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const field: FieldProps = {
    id,
    required,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined,
  };
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-label font-semibold text-ink">
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      <FieldContext.Provider value={field}>{children}</FieldContext.Provider>
      {hint && (
        <p id={hintId} className="text-sm text-ink-2">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 text-sm text-danger">
          <WarningCircle aria-hidden size={16} className="mt-[0.2em] shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
