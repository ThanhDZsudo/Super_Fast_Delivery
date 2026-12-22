import { AlertCircle } from 'lucide-react';

interface FieldErrorProps {
  message?: string;
  className?: string;
}

export function FieldError({ message, className = '' }: FieldErrorProps) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className={`mt-1.5 flex items-start gap-1 text-xs font-medium text-[#DC2626] ${className}`}
    >
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}
