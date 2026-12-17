import { Link, useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { EqmsMark } from '@/components/EqmsMark';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLocale } from '@/components/LocaleContext';

interface ForgotPasswordProps {
    [key: string]: unknown;
    flash: {
        status?: string | null;
    };
}

export default function ForgotPassword() {
    const { flash } = usePage<ForgotPasswordProps>().props;
    const { data, setData, post, processing, errors } = useForm({ username: '', email: '' });
    const { t } = useLocale();

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/forgot-password');
    };

    return (
        <main className="auth-page relative isolate flex flex-1 flex-col items-center justify-center gap-3 overflow-hidden     px-4 py-6 text-ink sm:px-6 sm:py-8">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute -left-24 -top-32 size-80 rounded-full bg-transparent blur-3xl" />
                <div className="absolute -right-24 top-1/4 size-96 rounded-full bg-transparent blur-3xl" />
                <div className="absolute -bottom-40 left-1/3 size-96 rounded-full bg-transparent blur-3xl" />
                <div className="absolute inset-0  bg-[size:28px_28px] opacity-40" />
            </div>
            <section className="relative z-10 flex min-h-[28rem] w-full max-w-md flex-col rounded-3xl border border-border bg-surface/90 p-6 shadow-[var(--surface-shadow)] backdrop-blur-xl sm:p-8">
                <Link href="/login" prefetch className="inline-flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <span className="flex size-10 items-center justify-center text-navy"><EqmsMark idPrefix="forgot-password" className="size-9" /></span>
                    <span className="text-sm font-bold tracking-[0.16em] text-ink">EQMS</span>
                </Link>

                <header className="mt-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{t('Account recovery')}</p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-navy">{t('Forgot password?')}</h1>
                    <p className="mt-2 text-sm leading-5 text-muted-text">
                        {t('Enter your EQMS username and email to receive reset instructions.')}
                    </p>
                </header>

                {flash?.status && (
                    <div className="mt-5 flex items-start gap-3 rounded-xl border border-primary/25 bg-primary-tint px-4 py-3 text-sm leading-5 text-navy" role="status" aria-live="polite">
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none" className="size-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M4 6.5h16v11H4z" />
                                <path d="m4.5 7 7.5 6 7.5-6" />
                            </svg>
                        </span>
                        <div className="min-w-0">
                            <p className="font-semibold">{t('Request received')}</p>
                            <p className="mt-0.5">{t(flash.status)}</p>
                            <p className="mt-1 text-xs leading-4 text-muted-text">
                                {t('Open the link to set a new password. No email? Check your details and try again in 60 seconds.')}
                            </p>
                        </div>
                    </div>
                )}

                <form onSubmit={submit} className="mt-6 space-y-5">
                    <div>
                        <Label htmlFor="recovery-username" className="text-sm font-medium text-ink">{t('Username')}</Label>
                        <Input
                            id="recovery-username"
                            type="text"
                            autoComplete="username"
                            required
                            autoFocus
                            value={data.username}
                            onChange={(event) => setData('username', event.target.value)}
                            aria-invalid={Boolean(errors.username)}
                            aria-describedby={errors.username ? 'recovery-username-error' : undefined}
                            placeholder={t('Your EQMS username')}
                            className="mt-2"
                        />
                        {errors.username && <p id="recovery-username-error" className="mt-2 text-sm text-danger" role="alert">{t(errors.username)}</p>}
                    </div>
                    <div>
                        <Label htmlFor="recovery-email" className="text-sm font-medium text-ink">{t('Email address')}</Label>
                        <Input
                            id="recovery-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={data.email}
                            onChange={(event) => setData('email', event.target.value)}
                            aria-invalid={Boolean(errors.email)}
                            aria-describedby={errors.email ? 'recovery-email-error' : undefined}
                            placeholder={t('name@example.edu')}
                            className="mt-2"
                        />
                        {errors.email && <p id="recovery-email-error" className="mt-2 text-sm text-danger" role="alert">{t(errors.email)}</p>}
                    </div>

                    <Button type="submit" size="lg" className="w-full" disabled={processing}>
                        {processing ? t('Sending...') : t('Send Reset Link')}
                    </Button>
                </form>

            </section>
            <Link
                href="/login"
                prefetch
                className="relative z-10 inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-medium text-muted-text transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="size-4">
                    <path d="M12.5 4.5 7 10l5.5 5.5M7.5 10H17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {t('Back to login')}
            </Link>
        </main>
    );
}
