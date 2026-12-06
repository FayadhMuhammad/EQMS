'use client';

import { useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { useLocale } from '@/components/LocaleContext';

export default function ModeratorPage() {
    const { t } = useLocale();
    const { props: { message } } = usePage<{ message: string }>();
    const { post, processing } = useForm({});

    function logout(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        post('/logout');
    }

    return (
        <main className="flex flex-1 items-center justify-center px-5 py-16">
            <section className="w-full max-w-xl rounded-2xl border border-border bg-surface p-8 shadow-[var(--surface-shadow)]">
                <p className="text-sm font-semibold uppercase tracking-wider text-primary">EQMS</p>
                <h1 className="mt-2 text-2xl font-bold text-navy">{t('Moderator access')}</h1>
                <p className="mt-4 text-muted-text">{t(message)}</p>
                <form onSubmit={logout} className="mt-7">
                    <button type="submit" disabled={processing} className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-surface shadow-[var(--surface-shadow)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary-hover active:translate-y-px disabled:opacity-60">
                        {t(processing ? 'Signing out...' : 'Sign out')}
                    </button>
                </form>
            </section>
        </main>
    );
}
