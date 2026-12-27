import { forwardRef, type InputHTMLAttributes } from 'react';

interface CheckboxFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  type?: 'checkbox' | 'radio';
}

export const CheckboxField = forwardRef<HTMLInputElement, CheckboxFieldProps>(
  function CheckboxField({ label, type = 'checkbox', ...props }, ref) {
    return (
      <label className="inline-flex min-h-11 items-center gap-2.5 text-sm">
        <input
          ref={ref}
          type={type}
          className="h-4 w-4 accent-teal-700 dark:accent-teal-400"
          {...props}
        />
        {label}
      </label>
    );
  }
);
