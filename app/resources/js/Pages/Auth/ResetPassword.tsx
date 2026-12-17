import { Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { EqmsMark } from '@/components/EqmsMark';
import { PasswordVisibilityToggle } from '@/components/PasswordVisibilityToggle';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLocale } from '@/components/LocaleContext';

interface ResetPasswordProps {
    [key: string]: unknown;
    token: string;
    email: string;
}

interface ResetPasswordForm {
    token: string;
    email: string;
    password: string;
    password_confirmation: string;
}

export default function ResetPassword() {
    const { token, email } = usePage<ResetPasswordProps>().props;
    const [showPassword, setShowPassword] = useState(false);
    const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false);
    const { t } = useLocale();
    const { data, setData, post, processing, errors } = useForm<ResetPasswordForm>({
        token,
        email,
        password: '',
        password_confirmation: '',
    });

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/reset-password');
    };

    return (
        <main className="auth-page relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-12 text-ink sm:px-6">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute -left-24 -top-32 size-80 rounded-full bg-transparent blur-3xl" />
                <div className="absolute -right-24 top-1/4 size-96 rounded-full bg-transparent blur-3xl" />
                <div className="absolute -bottom-40 left-1/3 size-96 rounded-full bg-transparent blur-3xl" />
                <div className="absolute inset-0 bg-[size:28px_28px] opacity-40" />
            </div>
            <section className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-[var(--surface-shadow)] sm:p-9">
                <Link href="/login" prefetch className="inline-flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <span className="flex size-10 items-center justify-center text-navy"><EqmsMark idPrefix="reset-password" className="size-9" /></span>
                    <span className="text-sm font-bold tracking-[0.16em] text-ink">EQMS</span>
                </Link>

                <header className="mt-8">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{t('Account recovery')}</p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-navy">{t('Choose a new password')}</h1>
                    <p className="mt-3 text-sm leading-6 text-muted-text">{t('Set a new password for your EQMS account.')}</p>
                </header>

                <form onSubmit={submit} className="mt-6 space-y-5">
                    <div>
                        <Label htmlFor="reset-email" className="text-sm font-medium text-ink">{t('Email address')}</Label>
                        <Input
                            id="reset-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={data.email}
                            onChange={(event) => setData('email', event.target.value)}
                            aria-invalid={Boolean(errors.email)}
                            aria-describedby={errors.email ? 'reset-email-error' : undefined}
                            className="mt-2"
                        />
                        {errors.email && <p id="reset-email-error" className="mt-2 text-sm text-danger" role="alert">{t(errors.email)}</p>}
                    </div>

                    <div>
                        <Label htmlFor="reset-password" className="text-sm font-medium text-ink">{t('New password')}</Label>
                        <div className="relative mt-2">
                            <Input
                                id="reset-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                required
                                minLength={8}
                                value={data.password}
                                onChange={(event) => setData('password', event.target.value)}
                                aria-invalid={Boolean(errors.password)}
                                aria-describedby={errors.password ? 'reset-password-error' : undefined}
                                className="pr-12"
                            />
                            <PasswordVisibilityToggle
                                visible={showPassword}
                                label={t('new password')}
                                onToggle={() => setShowPassword((visible) => !visible)}
                                className="absolute right-1 top-1/2 size-10 -translate-y-1/2"
                            />
                        </div>
                        {errors.password && <p id="reset-password-error" className="mt-2 text-sm text-danger" role="alert">{t(errors.password)}</p>}
                    </div>

                    <div>
                        <Label htmlFor="reset-password-confirmation" className="text-sm font-medium text-ink">{t('Confirm new password')}</Label>
                        <div className="relative mt-2">
                            <Input
                                id="reset-password-confirmation"
                                type={showPasswordConfirmation ? 'text' : 'password'}
                                autoComplete="new-password"
                                required
                                minLength={8}
                                value={data.password_confirmation}
                                onChange={(event) => setData('password_confirmation', event.target.value)}
                                aria-invalid={Boolean(errors.password_confirmation)}
                                aria-describedby={errors.password_confirmation ? 'reset-password-confirmation-error' : undefined}
                                className="pr-12"
                            />
                            <PasswordVisibilityToggle
                                visible={showPasswordConfirmation}
                                label={t('password confirmation')}
                                onToggle={() => setShowPasswordConfirmation((visible) => !visible)}
                                className="absolute right-1 top-1/2 size-10 -translate-y-1/2"
                            />
                        </div>
                        {errors.password_confirmation && <p id="reset-password-confirmation-error" className="mt-2 text-sm text-danger" role="alert">{t(errors.password_confirmation)}</p>}
                    </div>

                    <Button type="submit" size="lg" className="w-full" disabled={processing}>
                        {processing ? t('Updating password...') : t('Reset password')}
                    </Button>
                </form>

                <p className="mt-6 text-center text-sm text-muted-text">
                    <Link
                        href="/login"
                        prefetch
                        className="rounded-sm font-semibold text-primary no-underline hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        {t('Return to Login')}
                    </Link>
                </p>
            </section>
        </main>
    );
}
