import { Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { EqmsMark } from '@/components/EqmsMark';
import { Button } from '@/components/ui/button';
import { PasswordVisibilityToggle } from '@/components/PasswordVisibilityToggle';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLocale } from '@/components/LocaleContext';
import { ThemeToggle } from '@/components/ThemeToggle';

const googleLoginUrl = process.env.NODE_ENV === 'development'
    ? 'http://127.0.0.1:3000/auth/google/redirect'
    : '/auth/google/redirect';

interface FlashProps {
    status?: string | null;
    success?: string | null;
    error?: string | null;
}

export default function Login() {
    const { flash, switchAccount = false } = usePage<{ flash: FlashProps; switchAccount?: boolean }>().props;
    const [showPassword, setShowPassword] = useState(false);
    const { t } = useLocale();

    const { data, setData, post, processing, errors, reset } = useForm({
        username: '',
        password: '',
        remember: false,
    });

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(switchAccount ? '/login/switch-account' : '/login', {
            onFinish: () => reset('password'),
        });
    };

    const activeNotice = flash?.status || flash?.success;

    return (
        <main className="auth-page public-page-scale relative isolate flex flex-1 flex-col items-center justify-center gap-3 overflow-hidden     px-4 py-4 font-sans antialiased text-ink sm:px-6 sm:py-5">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute -left-24 -top-32 size-80 rounded-full bg-transparent blur-3xl" />
                <div className="absolute -right-24 top-1/4 size-96 rounded-full bg-transparent blur-3xl" />
                <div className="absolute -bottom-40 left-1/3 size-96 rounded-full bg-transparent blur-3xl" />
                <div className="absolute inset-0  bg-[size:28px_28px] opacity-40" />
            </div>
            <ThemeToggle className="auth-page-theme-toggle" />
            <section className="relative z-10 w-full max-w-sm rounded-3xl border border-border bg-surface/90 px-5 py-5 shadow-[var(--surface-shadow)] backdrop-blur-xl sm:px-6 sm:py-6">
                <div className="mx-auto w-full max-w-xs">
                    <header className="mb-4 text-center">
                        <div className="mb-3 flex justify-center" aria-hidden="true">
                            <EqmsMark idPrefix="login" className="size-9" />
                        </div>
                        <h2 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
                            {t('Welcome back')}
                        </h2>
                        <p className="mt-2 text-base font-medium leading-relaxed text-muted-text">
                            {t('Sign in to continue to')} <span className="landing-intro-title-accent">EQMS</span>.
                        </p>
                    </header>

                    {activeNotice && (
                        <div
                            className="mb-5 rounded-xl border border-border/70 bg-primary-tint/80 px-4 py-3 text-sm font-medium leading-relaxed text-navy"
                            role="status"
                            aria-live="polite"
                        >
                            {t(activeNotice)}
                        </div>
                    )}

                    {flash?.error && (
                        <div
                            className="mb-5 rounded-xl border border-danger/70 bg-danger-bg/80 px-4 py-3 text-sm font-medium leading-relaxed text-danger"
                            role="alert"
                        >
                            {t(flash.error)}
                        </div>
                    )}

                    <form className="auth-placeholder-form space-y-3" onSubmit={handleSubmit} noValidate>
                        <div>
                            <Label
                                htmlFor="username"
                                className="mb-2 block text-sm font-medium leading-relaxed text-muted-text"
                            >
                                {t('Username or Email')}
                            </Label>
                            <div data-auth-field className={`flex overflow-hidden rounded-xl border bg-surface transition-colors focus-within:ring-4 focus-within:ring-primary ${
                                errors.username
                                    ? 'border-danger focus-within:border-danger focus-within:ring-danger/5'
                                    : 'border-border focus-within:border-primary'
                            }`}>
                                <Input
                                    id="username"
                                    name="username"
                                    type="text"
                                    autoComplete="username"
                                    required
                                    value={data.username}
                                    onChange={(event) => setData('username', event.target.value)}
                                    aria-invalid={Boolean(errors.username)}
                                    aria-describedby={errors.username ? 'username-error' : undefined}
                                    placeholder={t('Enter your username or email')}
                                    className="h-11 min-w-0 rounded-none border-0 bg-transparent text-base shadow-none hover:border-0 focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0"
                                />
                            </div>
                            {errors.username ? (
                                <p
                                    id="username-error"
                                    className="mt-2 text-sm font-medium leading-relaxed text-danger"
                                    role="alert"
                                >
                                    {t(errors.username)}
                                </p>
                            ) : null}
                        </div>

                        <div>
                            <Label
                                htmlFor="password"
                                className="mb-2 block text-sm font-medium leading-relaxed text-muted-text"
                            >
                                {t('Password')}
                            </Label>
                            <div data-auth-field className={`flex overflow-hidden rounded-xl border bg-surface transition-colors focus-within:ring-4 focus-within:ring-primary ${
                                errors.password
                                    ? 'border-danger focus-within:border-danger focus-within:ring-danger/5'
                                    : 'border-border focus-within:border-primary'
                            }`}>
                                <Input
                                    id="password"
                                    name="password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    required
                                    value={data.password}
                                    onChange={(event) => setData('password', event.target.value)}
                                    aria-invalid={Boolean(errors.password)}
                                    aria-describedby={errors.password ? 'password-error' : undefined}
                                    className="h-11 min-w-0 rounded-none border-0 bg-transparent text-base shadow-none hover:border-0 focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0"
                                    placeholder={t('Enter your password')}
                                />
                                <PasswordVisibilityToggle
                                    visible={showPassword}
                                    label={t('password')}
                                    onToggle={() => setShowPassword((visible) => !visible)}
                                    className="h-11 w-11 shrink-0 rounded-none border-0 border-l border-border bg-transparent p-0 shadow-none hover:translate-y-0 hover:bg-background focus-visible:z-10 focus-visible:ring-0"
                                />
                            </div>
                            {errors.password ? (
                                <p
                                    id="password-error"
                                    className="mt-2 text-sm font-medium leading-relaxed text-danger"
                                    role="alert"
                                >
                                    {t(errors.password)}
                                </p>
                            ) : null}
                        </div>

                        <div className="flex items-center justify-between gap-4">
                            <Label
                                htmlFor="remember"
                                className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-1.5 text-sm font-medium text-muted-text transition-colors hover:bg-background"
                            >
                                <span className="relative size-4 shrink-0">
                                    <Input
                                        id="remember"
                                        name="remember"
                                        type="checkbox"
                                        checked={data.remember}
                                        onChange={(event) => setData('remember', event.target.checked)}
                                        className="login-remember-checkbox peer absolute inset-0 size-full cursor-pointer appearance-none rounded-[5px] border border-input-border bg-transparent p-0 shadow-sm transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    />
                                    <svg
                                        aria-hidden="true"
                                        viewBox="0 0 16 16"
                                        fill="none"
                                        className="login-remember-checkmark pointer-events-none absolute inset-0 m-auto size-2.5 opacity-0 transition-opacity peer-checked:opacity-100"
                                    >
                                        <path
                                            d="m3.25 8.25 3 3 6.5-6.5"
                                            stroke="currentColor"
                                            strokeWidth="2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                    </svg>
                                </span>
                                {t('Remember me')}
                            </Label>
                            <Button
                                asChild
                                variant="link"
                                size="link"
                                className="rounded-md text-sm font-medium text-primary no-underline hover:text-navy hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                            >
                                <Link href="/forgot-password" prefetch>{t('Forgot password?')}</Link>
                            </Button>
                        </div>

                        <Button type="submit" size="lg" className="h-11 w-full bg-primary text-base font-medium text-surface shadow-[var(--surface-shadow)] hover:bg-primary-hover" disabled={processing}>
                            {processing ? t('Signing in...') : t('Sign in')}
                        </Button>

                        <div className="my-1 flex items-center gap-3" aria-hidden="true">
                            <span className="h-px flex-1 bg-border" />
                            <span className="text-xs font-medium uppercase tracking-wide text-muted-text">{t('or')}</span>
                            <span className="h-px flex-1 bg-border" />
                        </div>
                        <Button asChild variant="outline" size="lg" className="h-11 w-full border-border/80 bg-surface text-base font-medium text-ink shadow-none hover:bg-background">
                            <a href={googleLoginUrl}>
                                <GoogleMark />
                                {t('Continue with Google')}
                            </a>
                        </Button>
                    </form>

                    <p className="mt-4 text-center text-base font-medium leading-relaxed text-muted-text">
                        {t('New to EQMS?')}{' '}
                        <Button
                            asChild
                            variant="link"
                            size="link"
                            className="rounded-md font-semibold text-primary no-underline hover:text-navy hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                            <Link href="/register" prefetch>{t('Create an account')}</Link>
                        </Button>
                    </p>
                </div>
            </section>
            <Link
                href="/"
                prefetch
                className="relative z-10 inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-medium text-muted-text transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="size-4">
                    <path d="M12.5 4.5 7 10l5.5 5.5M7.5 10H17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {t('Back to Home')}
            </Link>
        </main>
    );
}

function GoogleMark() {
    return (
        <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5">
            <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z" />
            <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44Z" />
            <path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8l6.8-5.3Z" />
            <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 5.9 29.5 4 24 4A20 20 0 0 0 5.8 15.1l6.8 5.3C14.2 15.6 18.7 12 24 12Z" />
        </svg>
    );
}
