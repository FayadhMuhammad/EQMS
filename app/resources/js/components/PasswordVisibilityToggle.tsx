import { Button } from '@/components/ui/button';
import { useLocale } from '@/components/LocaleContext';

interface PasswordVisibilityToggleProps {
    visible: boolean;
    label: string;
    onToggle: () => void;
    className?: string;
}

export function PasswordVisibilityToggle({
    visible,
    label,
    onToggle,
    className = '',
}: PasswordVisibilityToggleProps) {
    const { t } = useLocale();
    const action = t(visible ? 'Hide' : 'Show');

    return (
        <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`${action} ${label}`}
            aria-pressed={visible}
            title={`${action} ${label}`}
            onClick={onToggle}
            className={className}
        >
            <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-5"
            >
                {visible ? (
                    <>
                        <path d="M3 3 21 21" />
                        <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                        <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.3 0 10 7 10 7a15.8 15.8 0 0 1-3.1 3.8M6.2 6.2C3.5 8.1 2 12 2 12s3.7 7 10 7c1.4 0 2.7-.4 3.8-1" />
                    </>
                ) : (
                    <>
                        <path d="M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7-10-7-10-7Z" />
                        <circle cx="12" cy="12" r="2.5" />
                    </>
                )}
            </svg>
        </Button>
    );
}
