import type { ReactNode } from 'react';

export function RequiredMark({ className = '' }: { className?: string }) {
  return (
    <span
      data-required-mark="true"
      aria-hidden="true"
      className={`ml-0.5 inline-block select-none font-bold text-[#DC2626] dark:text-red-400 before:content-['*'] ${className}`}
    />
  );
}

interface FormLabelProps {
  htmlFor?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}

export function FormLabel({
  htmlFor,
  required = false,
  children,
  className = 'mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300',
}: FormLabelProps) {
  return (
    <label htmlFor={htmlFor} className={className}>
      {children}
      {required && <RequiredMark />}
    </label>
  );
}
