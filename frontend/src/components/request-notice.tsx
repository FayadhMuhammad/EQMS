'use client';

import { useEffect, useState } from 'react';
import { useLocale } from '@/components/LocaleContext';

export function RequestNotice() {
    const { t } = useLocale();
    const [message, setMessage] = useState('');

    useEffect(() => {
        const showNotice = (event: Event) => {
            const detail = (event as CustomEvent<unknown>).detail;
            if (typeof detail === 'string') setMessage(detail);
        };

        window.addEventListener('eqms:request-error', showNotice);
        return () => window.removeEventListener('eqms:request-error', showNotice);
    }, []);

    if (!message) return null;

    return (
        <div role="alert" className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-xl items-start justify-between gap-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger shadow-[var(--surface-shadow)]">
            <span>{t(message)}</span>
            <button type="button" onClick={() => setMessage('')} className="font-semibold underline underline-offset-2">
                Dismiss
            </button>
        </div>
    );
}
