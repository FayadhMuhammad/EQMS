import { Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { EqmsMark } from '@/components/EqmsMark';
import { PasswordVisibilityToggle } from '@/components/PasswordVisibilityToggle';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/ui/select-field';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLocale } from '@/components/LocaleContext';

const googleRegistrationUrl = (role: string) => {
    const path = process.env.NODE_ENV === 'development'
        ? 'http://127.0.0.1:3000/auth/google/register'
        : '/auth/google/register';

    return `${path}?role=${encodeURIComponent(role)}`;
};

type RegisterFormData = {
    username: string;
    email: string;
    password: string;
    password_confirmation: string;
    role: string;
};

interface RegisterPageProps {
    [key: string]: unknown;
    flash: {
        error?: string | null;
    };
}

export default function Register() {
    const { flash } = usePage<RegisterPageProps>().props;
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const { t } = useLocale();

    const { data, setData, post, processing, errors, reset } = useForm<RegisterFormData>({
        username: '',
        email: '',
        password: '',
        password_confirmation: '',
        role: 'lecturer',
    });

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/register', {
            onFinish: () => reset('password', 'password_confirmation'),
        });
    };

    return (
        <main className="auth-page public-page-scale relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-4 text-ink sm:py-6">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute -left-24 -top-32 size-80 rounded-full bg-transparent blur-3xl" />
                <div className="absolute -right-24 top-1/4 size-96 rounded-full bg-transparent blur-3xl" />
                <div className="absolute -bottom-40 left-1/3 size-96 rounded-full bg-transparent blur-3xl" />
                <div className="absolute inset-0  bg-[size:28px_28px] opacity-40" />
            </div>
            <ThemeToggle className="auth-page-theme-toggle" />
            <div className="relative z-10 grid w-full max-w-4xl overflow-hidden rounded-3xl border border-border bg-surface/90 shadow-[var(--surface-shadow)] backdrop-blur-xl md:grid-cols-[0.95fr_1.05fr]">
                <aside className="relative isolate flex flex-col justify-between overflow-hidden px-5 py-5 text-surface sm:px-7 sm:py-6 lg:px-8 lg:py-7">
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                        <div className="absolute -right-20 -top-20 size-64 rounded-full bg-transparent blur-3xl" />
                        <div className="absolute -bottom-24 -left-16 size-72 rounded-full bg-primary-tint/20 blur-3xl" />
                        <div className="absolute inset-0 bg-[size:24px_24px] opacity-30" />
                    </div>
                    <div className="relative z-10">
                        <Link
                            href="/"
                            prefetch
                            aria-label={t('EQMS home')}
                            className="inline-flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-surface focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
                        >
                            <EqmsMark idPrefix="register" className="size-9" />
                            <span className="text-sm font-semibold tracking-[0.14em]">EQMS</span>
                        </Link>
                        <h2 className="mt-2 max-w-sm text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
                            {t('Join the academic workspace')}
                        </h2>
                        <p className="mt-3 max-w-sm text-base leading-6 text-surface/90">
                            {t('Choose a Lecturer or Moderator account for the EQMS workflow.')}
                        </p>
                    </div>
                    <p
                        className="relative z-10 mt-8 max-w-sm rounded-xl border border-surface/20 bg-surface/10 px-4 py-3 text-sm leading-6 text-surface/90 shadow-[inset_0_1px_0_rgb(255_255_255/0.1)] backdrop-blur-sm"
                        role="status"
                    >
                        {t('Moderator access requires administrator approval. We will email you when it is approved.')}
                    </p>
                </aside>
                <section className="flex items-center justify-center px-5 py-5 sm:px-7 sm:py-6 lg:px-8 lg:py-6">
                    <div className="w-full max-w-sm">
                        <header className="mb-3">
                            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy">
                                {t('Create an')} <span className="landing-intro-title-accent">{t('account')}</span>
                            </h1>
                        </header>

                        {errors.role && (
                            <div
                                className="mb-3 rounded-lg border border-danger bg-danger-bg px-3 py-2 text-sm text-danger"
                                role="alert"
                            >
                                {t(errors.role)}
                            </div>
                        )}

                        {flash?.error && (
                            <div
                                className="mb-3 rounded-lg border border-danger bg-danger-bg px-3 py-2 text-sm text-danger"
                                role="alert"
                            >
                                {t(flash.error)}
                            </div>
                        )}

                        <form className="auth-placeholder-form space-y-2" onSubmit={handleSubmit} noValidate>
                            <div>
                                <Label htmlFor="register-role" className="mb-1 block text-sm font-medium text-ink">
                                    {t('Register as')}
                                </Label>
                                <SelectField
                                    id="register-role"
                                    value={data.role}
                                    onChange={(event) => setData('role', event.target.value)}
                                    aria-invalid={Boolean(errors.role)}
                                    aria-describedby={errors.role ? 'register-role-error' : undefined}
                                    className="h-11 text-base"
                                >
                                    <option value="lecturer">{t('Lecturer')}</option>
                                    <option value="moderator">{t('Moderator')}</option>
                                </SelectField>
                                {errors.role && (
                                    <p id="register-role-error" className="mt-2 text-sm text-danger" role="alert">
                                        {t(errors.role)}
                                    </p>
                                )}
                            </div>
                            <div>
                                <Label
                                    htmlFor="register-username"
                                    className="mb-1 block text-sm font-medium text-ink"
                                >
                                    {t('Username')}
                                </Label>
                                <div data-auth-field className={`flex overflow-hidden rounded-xl border bg-surface transition-colors focus-within:ring-4 focus-within:ring-primary ${
                                    errors.username
                                        ? 'border-danger focus-within:border-danger focus-within:ring-danger/5'
                                        : 'border-border focus-within:border-primary'
                                }`}>
                                    <Input
                                        id="register-username"
                                        name="username"
                                        type="text"
                                        autoComplete="username"
                                        required
                                        value={data.username}
                                        onChange={(event) => setData('username', event.target.value)}
                                        aria-invalid={Boolean(errors.username)}
                                        aria-describedby={
                                            errors.username ? 'register-username-error' : undefined
                                        }
                                        placeholder={t('Choose a username')}
                                        className="h-11 min-w-0 rounded-none border-0 bg-transparent text-base shadow-none hover:border-0 focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0"
                                    />
                                </div>
                                {errors.username ? (
                                    <p
                                        id="register-username-error"
                                        className="mt-2 text-sm text-danger"
                                        role="alert"
                                    >
                                        {t(errors.username)}
                                    </p>
                                ) : null}
                            </div>

                            <div>
                                <Label
                                    htmlFor="register-email"
                                    className="mb-1 block text-sm font-medium text-ink"
                                >
                                    {t('Email address')}
                                </Label>
                                <div data-auth-field className={`flex overflow-hidden rounded-xl border bg-surface transition-colors focus-within:ring-4 focus-within:ring-primary ${
                                    errors.email
                                        ? 'border-danger focus-within:border-danger focus-within:ring-danger/5'
                                        : 'border-border focus-within:border-primary'
                                }`}>
                                    <Input
                                        id="register-email"
                                        name="email"
                                        type="email"
                                        autoComplete="email"
                                        required
                                        value={data.email}
                                        onChange={(event) => setData('email', event.target.value)}
                                        aria-invalid={Boolean(errors.email)}
                                        aria-describedby={
                                            errors.email ? 'register-email-error' : undefined
                                        }
                                        placeholder={t('name@example.edu')}
                                        className="h-11 min-w-0 rounded-none border-0 bg-transparent text-base shadow-none hover:border-0 focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0"
                                    />
                                </div>
                                {errors.email ? (
                                    <p
                                        id="register-email-error"
                                        className="mt-2 text-sm text-danger"
                                        role="alert"
                                    >
                                        {t(errors.email)}
                                    </p>
                                ) : null}
                            </div>

                            <div>
                                <Label
                                    htmlFor="register-password"
                                    className="mb-1 block text-sm font-medium text-ink"
                                >
                                    {t('Password')}
                                </Label>
                                <div data-auth-field className={`flex overflow-hidden rounded-xl border bg-surface transition-colors focus-within:ring-4 focus-within:ring-primary ${
                                    errors.password
                                        ? 'border-danger focus-within:border-danger focus-within:ring-danger/5'
                                        : 'border-border focus-within:border-primary'
                                }`}>
                                    <Input
                                        id="register-password"
                                        name="password"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        required
                                        value={data.password}
                                        onChange={(event) => setData('password', event.target.value)}
                                        aria-invalid={Boolean(errors.password)}
                                        aria-describedby={
                                            errors.password ? 'register-password-error' : undefined
                                        }
                                        className="h-11 min-w-0 rounded-none border-0 bg-transparent text-base shadow-none hover:border-0 focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0"
                                        placeholder={t('Create a password')}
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
                                        id="register-password-error"
                                        className="mt-2 text-sm text-danger"
                                        role="alert"
                                    >
                                        {t(errors.password)}
                                    </p>
                                ) : null}
                            </div>

                            <div>
                                <Label
                                    htmlFor="register-confirm-password"
                                    className="mb-1 block text-sm font-medium text-ink"
                                >
                                    {t('Confirm password')}
                                </Label>
                                <div data-auth-field className={`flex overflow-hidden rounded-xl border bg-surface transition-colors focus-within:ring-4 focus-within:ring-primary ${
                                    errors.password_confirmation
                                        ? 'border-danger focus-within:border-danger focus-within:ring-danger/5'
                                        : 'border-border focus-within:border-primary'
                                }`}>
                                    <Input
                                        id="register-confirm-password"
                                        name="password_confirmation"
                                        type={showConfirmPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        required
                                        value={data.password_confirmation}
                                        onChange={(event) =>
                                            setData('password_confirmation', event.target.value)
                                        }
                                        aria-invalid={Boolean(errors.password_confirmation)}
                                        aria-describedby={
                                            errors.password_confirmation
                                                ? 'register-confirm-password-error'
                                                : undefined
                                        }
                                        className="h-11 min-w-0 rounded-none border-0 bg-transparent text-base shadow-none hover:border-0 focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0"
                                        placeholder={t('Re-enter your password')}
                                    />
                                    <PasswordVisibilityToggle
                                        visible={showConfirmPassword}
                                        label={t('password confirmation')}
                                        onToggle={() =>
                                            setShowConfirmPassword((visible) => !visible)
                                        }
                                        className="h-11 w-11 shrink-0 rounded-none border-0 border-l border-border bg-transparent p-0 shadow-none hover:translate-y-0 hover:bg-background focus-visible:z-10 focus-visible:ring-0"
                                    />
                                </div>
                                {errors.password_confirmation ? (
                                    <p
                                        id="register-confirm-password-error"
                                        className="mt-2 text-sm text-danger"
                                        role="alert"
                                    >
                                        {t(errors.password_confirmation)}
                                    </p>
                                ) : null}
                            </div>

                            <Button type="submit" size="lg" className="mt-3 h-11 w-full text-base" disabled={processing}>
                                {processing
                                    ? data.role === 'moderator'
                                        ? t('Submitting access request...')
                                        : t('Creating account...')
                                    : data.role === 'lecturer'
                                        ? t('Create Lecturer account')
                                        : t('Request Access')}
                            </Button>
                        </form>

                        <div className="my-1 flex items-center gap-3" aria-hidden="true">
                            <span className="h-px flex-1 bg-border" />
                            <span className="text-xs font-medium uppercase tracking-wide text-muted-text">{t('or')}</span>
                            <span className="h-px flex-1 bg-border" />
                        </div>
                        <Button asChild variant="outline" size="lg" className="h-11 w-full text-base">
                            <a href={googleRegistrationUrl(data.role)}>
                                <GoogleMark />
                                {data.role === 'moderator'
                                    ? t('Request Access with Google')
                                    : t('Sign up with Google')}
                            </a>
                        </Button>
                        <p className="mt-4 text-center text-sm text-muted-text">
                            {t('Already have an account?')}{' '}
                            <Link
                                href="/login"
                                prefetch
                                className="font-semibold text-primary underline-offset-4 hover:text-primary-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                            >
                                {t('Sign in')}
                            </Link>
                        </p>
                        <p className="mt-2 text-center text-sm leading-5 text-muted-text">
                            {t('Your selected role is used for new Google accounts.')}
                        </p>
                    </div>
                </section>
            </div>
        </main>
    );
}

function GoogleMark() {
    return (
        <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5 text-muted-text">
            <path fill="currentColor" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z" />
            <path fill="currentColor" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44Z" />
            <path fill="currentColor" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8l6.8-5.3Z" />
            <path fill="currentColor" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 5.9 29.5 4 24 4A20 20 0 0 0 5.8 15.1l6.8 5.3C14.2 15.6 18.7 12 24 12Z" />
        </svg>
    );
}
