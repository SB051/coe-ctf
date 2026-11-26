"use client";
import { Children, cloneElement, isValidElement, useId } from "react";
import { cn } from "@/lib/cn";

const control =
  "block w-full rounded-control border border-line-strong bg-surface px-3 text-base text-ink placeholder:text-ink-2/70 " +
  "transition-colors duration-[120ms] hover:border-ink-2 focus-visible:border-ink " +
  "aria-[invalid=true]:border-fault aria-[invalid=true]:bg-fault/4 disabled:opacity-60";

export function Input({ className, ...rest }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, "h-11 sm:h-10", className)} {...rest} />;
}

export function Textarea({ className, rows = 4, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={cn(control, "py-2 leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(control, "h-11 appearance-none pr-9 sm:h-10", className)} {...rest}>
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
  /** Exactly one control (Input/Select/Textarea). id, aria-describedby and aria-invalid are injected. */
  children: React.ReactElement<Record<string, unknown>>;
};

export function FormField({ label, hint, error, required, className, children }: FormFieldProps) {
  const auto = useId();
  const child = Children.only(children);
  const id = (isValidElement(child) && (child.props.id as string)) || auto;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
        {required && <span className="text-fault"> *</span>}
      </label>
      {cloneElement(child, {
        id,
        required,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined,
      })}
      {hint && !error && (
        <p id={hintId} className="text-xs text-ink-2">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-fault">
          {error}
        </p>
      )}
    </div>
  );
}
