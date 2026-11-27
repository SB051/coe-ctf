"use client";
import { createContext, useContext, useId } from "react";
import { cn } from "@/lib/cn";

const control =
  "block w-full rounded-control border border-line-strong bg-surface px-3 text-base text-ink placeholder:text-ink-2/70 " +
  "transition-colors duration-[120ms] hover:border-ink-2 focus-visible:border-accent " +
  "aria-[invalid=true]:border-danger aria-[invalid=true]:bg-danger/5 disabled:opacity-60";

/**
 * FormField hands id / required / aria-* to its control through context instead of cloning the
 * child, so it also works when a server component passes the control (RSC children are opaque).
 */
type FieldProps = { id: string; required?: boolean; "aria-invalid"?: true; "aria-describedby"?: string };
const FieldContext = createContext<FieldProps | null>(null);
/** Field props first, the control's own props win (e.g. an explicit `required={false}`). */
const useFieldProps = () => useContext(FieldContext) ?? {};

export function Input({ className, ...rest }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, "h-11 sm:h-10", className)} {...useFieldProps()} {...rest} />;
}

export function Textarea({ className, rows = 4, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={cn(control, "py-2 leading-relaxed", className)} {...useFieldProps()} {...rest} />;
}

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const field = useFieldProps();
  return (
    <div className="relative">
      <select className={cn(control, "h-11 appearance-none pr-9 sm:h-10", className)} {...field} {...rest}>
        {children}
      </select>
      <svg aria-hidden viewBox="0 0 12 8" className="pointer-events-none absolute top-1/2 right-3 h-2 w-3 -translate-y-1/2 text-ink-2">
        <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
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
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      <FieldContext.Provider value={field}>{children}</FieldContext.Provider>
      {hint && !error && (
        <p id={hintId} className="text-xs text-ink-2">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
