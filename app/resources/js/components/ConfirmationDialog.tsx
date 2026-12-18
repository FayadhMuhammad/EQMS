import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';

export interface ConfirmationOptions {
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel?: string;
    destructive?: boolean;
    confirmClassName?: string;
}

interface ConfirmationDialogProps {
    request: ConfirmationOptions | null;
    onResolve: (confirmed: boolean) => void;
}

function ConfirmationDialog({ request, onResolve }: ConfirmationDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const id = useId();
    const titleId = `confirmation-title-${id}`;
    const descriptionId = `confirmation-description-${id}`;

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        if (request && !dialog.open) {
            dialog.showModal();
        } else if (!request && dialog.open) {
            dialog.close();
        }
    }, [request]);

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={request ? titleId : undefined}
            aria-describedby={request ? descriptionId : undefined}
            onCancel={(event) => {
                event.preventDefault();
                onResolve(false);
            }}
            onClose={() => {
                if (request) onResolve(false);
            }}
            className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-surface p-0 text-ink shadow-2xl backdrop:bg-navy/60 backdrop:backdrop-blur-sm"
        >
            {request && (
                <div className="p-6">
                    <h2 id={titleId} className="text-lg font-semibold text-ink">{request.title}</h2>
                    <p id={descriptionId} className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-text">
                        {request.message}
                    </p>
                    <div className="mt-6 flex justify-end gap-3">
                        <Button type="button" variant="outline" autoFocus onClick={() => onResolve(false)}>
                            {request.cancelLabel ?? 'Cancel'}
                        </Button>
                        <Button
                            type="button"
                            variant={request.destructive ? 'destructive' : 'default'}
                            className={request.confirmClassName}
                            onClick={() => onResolve(true)}
                        >
                            {request.confirmLabel}
                        </Button>
                    </div>
                </div>
            )}
        </dialog>
    );
}

export function useConfirmation() {
    const [request, setRequest] = useState<ConfirmationOptions | null>(null);
    const resolveRef = useRef<((confirmed: boolean) => void) | null>(null);

    const confirm = useCallback((options: ConfirmationOptions) => new Promise<boolean>((resolve) => {
        resolveRef.current?.(false);
        resolveRef.current = resolve;
        setRequest(options);
    }), []);

    const resolve = useCallback((confirmed: boolean) => {
        const currentResolve = resolveRef.current;
        resolveRef.current = null;
        setRequest(null);
        currentResolve?.(confirmed);
    }, []);

    return {
        confirm,
        dialog: <ConfirmationDialog request={request} onResolve={resolve} />,
    };
}
