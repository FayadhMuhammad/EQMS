import type { ReactNode, SelectHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
    children: ReactNode;
    containerClassName?: string;
}

function SelectField({
    children,
    className,
    containerClassName,
    ...props
}: SelectFieldProps) {
    return (
        <div className={cn('relative', containerClassName)}>
            <select
                {...props}
                className={cn(
                    'h-10 w-full appearance-none rounded-lg border border-input bg-surface px-3 pr-10 font-sans text-sm text-foreground outline-none transition-[background-color,border-color,box-shadow] hover:border-input-border focus-visible:border-ring focus-visible:bg-surface focus-visible:ring-2 focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/15 disabled:cursor-not-allowed disabled:bg-muted/60 disabled:opacity-70',
                    className,
                )}
            >
                {children}
            </select>
            <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            >
                <path
                    d="m5.5 7.5 4.5 4.5 4.5-4.5"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </svg>
        </div>
    );
}

export { SelectField };
