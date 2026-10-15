import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
    'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px disabled:pointer-events-none disabled:opacity-50',
    {
        variants: {
            variant: {
                default: 'bg-primary text-primary-foreground shadow-sm shadow-primary/10 hover:-translate-y-px hover:bg-primary/95 hover:shadow-md active:translate-y-0',
                destructive:
                    'bg-destructive text-destructive-foreground shadow-sm hover:-translate-y-px hover:bg-destructive/90 hover:shadow-md active:translate-y-0',
                outline:
                    'border border-input bg-white shadow-sm hover:-translate-y-px hover:border-slate-300 hover:bg-accent hover:text-accent-foreground',
                secondary:
                    'bg-secondary text-secondary-foreground hover:bg-secondary/80',
                ghost: 'hover:bg-accent hover:text-accent-foreground',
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
                className={resolvedClassName}
                {...props}
            />
        );
    }

    return (
        <button
            data-slot="button"
            type={type ?? 'button'}
            className={resolvedClassName}
            {...props}
        />
    );
}

export { Button, buttonVariants };
export type { ButtonProps };
