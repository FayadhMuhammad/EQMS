import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
    'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px disabled:pointer-events-none disabled:opacity-50',
    {
        variants: {
            variant: {
                default: 'bg-primary text-surface hover:-translate-y-px hover:bg-primary-hover active:translate-y-0',
                destructive:
                    'border border-border bg-surface text-danger hover:-translate-y-px hover:bg-danger-bg active:translate-y-0',
                outline:
                    'border border-border bg-surface text-ink hover:-translate-y-px hover:bg-primary-tint hover:text-ink',
                secondary:
                    'border border-border bg-surface text-ink hover:bg-primary-tint',
                ghost: 'bg-surface text-ink hover:bg-primary-tint hover:text-ink',
                link: 'text-primary underline-offset-4 hover:underline',
            },
            size: {
                default: 'h-10 px-4 py-2',
                sm: 'h-9 px-4',
                lg: 'h-12 px-8',
                icon: 'size-10',
                link: 'h-auto p-0',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'default',
        },
    },
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
    VariantProps<typeof buttonVariants> & {
        asChild?: boolean;
    };

function Button({
    asChild = false,
    className,
    size,
    type,
    variant,
    ...props
}: ButtonProps) {
    const resolvedClassName = cn(buttonVariants({ className, size, variant }));

    if (asChild) {
        return (
            <Slot
                data-slot="button"
                data-button-size={size ?? 'default'}
                data-button-variant={variant ?? 'default'}
                className={resolvedClassName}
                {...props}
            />
        );
    }

    return (
        <button
            data-slot="button"
            data-button-size={size ?? 'default'}
            data-button-variant={variant ?? 'default'}
            type={type ?? 'button'}
            className={resolvedClassName}
            {...props}
        />
    );
}

export { Button, buttonVariants };
export type { ButtonProps };
