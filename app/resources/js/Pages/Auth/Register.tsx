import { Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const googleRegistrationUrl = process.env.NODE_ENV === 'development'
    ? 'http://127.0.0.1:3000/auth/google/register'
    : '/auth/google/register';

type RegisterFormData = {
    username: string;
    email: string;
    password: string;
    password_confirmation: string;
    role?: string;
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

    const { data, setData, post, processing, errors, reset } = useForm<RegisterFormData>({
        username: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/register', {
            onFinish: () => reset('password', 'password_confirmation'),
        });
    };

    return (
        <main className="auth-page flex flex-1 items-center justify-center bg-gradient-to-br from-slate-50 via-white to-blue-50/60 px-4 py-6 text-slate-900 sm:px-6 sm:py-10">
            <div className="grid w-full max-w-6xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/10 md:grid-cols-[0.95fr_1.05fr]">
                <aside className="flex flex-col justify-between bg-blue-950 px-6 py-7 text-white sm:px-9 sm:py-9 lg:px-12 lg:py-11">
                    <div>
                        <Link
                            href="/"
                            aria-label="EQMS home"
                            className="inline-flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-blue-950"
                        >
                            <span className="flex size-11 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-sm font-bold tracking-wide">
                                EQ
                            </span>
                            <span className="text-sm font-semibold tracking-[0.16em]">
                                EQMS
                            </span>
                        </Link>
                        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">
                            Lecturer access
                        </p>
                        <h1 className="mt-3 max-w-sm text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
                            Join the academic workspace
                        </h1>
                        <p className="mt-3 max-w-sm text-sm leading-5 text-blue-100">
                            Lecturer self-registration only. Admin and Moderator accounts are provisioned by EQMS administrators.
                        </p>
                    </div>

                    <div className="mt-5 border-t border-white/15 pt-3">
                        <p className="text-xs leading-5 text-blue-200">
                            New Lecturer accounts are activated immediately upon registration.
                        </p>
                    </div>
                </aside>

                <section className="flex items-center justify-center px-5 py-7 sm:px-8 sm:py-9 lg:px-12 lg:py-11">
                    <div className="w-full max-w-md">
                        <header className="mb-4">
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-800">
                                Lecturer registration
                            </p>
                            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                                Create an account
                            </h2>
                            <p className="mt-1 text-sm leading-5 text-slate-600">
                                Register as an academic lecturer to submit assessment questions.
                            </p>
                        </header>

                        {errors.role && (
                            <div
                                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-950"
                                role="alert"
                            >
                                {errors.role}
                            </div>
                        )}

                        {flash?.error && (
                            <div
                                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-950"
                                role="alert"
                            >
                                {flash.error}
                            </div>
                        )}

                        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
                            <div>
                                <Label
                                    htmlFor="register-username"
                                    className="mb-1 block text-sm font-medium text-slate-800"
                                >
                                    Username
                                </Label>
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
                                    placeholder="Choose a username"
                                    className="h-10"
                                />
                                {errors.username ? (
                                    <p
                                        id="register-username-error"
                                        className="mt-2 text-sm text-red-700"
                                        role="alert"
                                    >
                                        {errors.username}
                                    </p>
                                ) : null}
                            </div>

                            <div>
                                <Label
                                    htmlFor="register-email"
                                    className="mb-1 block text-sm font-medium text-slate-800"
                                >
                                    Email address
                                </Label>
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
                                    placeholder="name@example.edu"
                                    className="h-10"
                                />
                                {errors.email ? (
                                    <p
                                        id="register-email-error"
                                        className="mt-2 text-sm text-red-700"
                                        role="alert"
                                    >
                                        {errors.email}
                                    </p>
                                ) : null}
                            </div>

                            <div>
                                <Label
                                    htmlFor="register-password"
                                    className="mb-1 block text-sm font-medium text-slate-800"
                                >
                                    Password
                                </Label>
                                <div className="flex rounded-lg shadow-sm focus-within:ring-4 focus-within:ring-blue-100">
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
                                        className="h-10 min-w-0 rounded-r-none shadow-none focus-visible:ring-0"
                                        placeholder="Create a password"
                                    />
                                    <Button
                                        type="button"
                                        variant="outline"
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        aria-pressed={showPassword}
                                        onClick={() => setShowPassword((visible) => !visible)}
                                        className="h-10 shrink-0 rounded-l-none border-l-0 px-4 focus-visible:z-10"
                                    >
                                        {showPassword ? 'Hide' : 'Show'}
                                    </Button>
                                </div>
                                {errors.password ? (
                                    <p
                                        id="register-password-error"
                                        className="mt-2 text-sm text-red-700"
                                        role="alert"
                                    >
                                        {errors.password}
                                    </p>
                                ) : null}
                            </div>

                            <div>
                                <Label
                                    htmlFor="register-confirm-password"
                                    className="mb-1 block text-sm font-medium text-slate-800"
                                >
                                    Confirm password
                                </Label>
                                <div className="flex rounded-lg shadow-sm focus-within:ring-4 focus-within:ring-blue-100">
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
                                        className="h-10 min-w-0 rounded-r-none shadow-none focus-visible:ring-0"
                                        placeholder="Re-enter your password"
                                    />
                                    <Button
                                        type="button"
                                        variant="outline"
                                        aria-label={
                                            showConfirmPassword
                                                ? 'Hide password confirmation'
                                                : 'Show password confirmation'
                                        }
                                        aria-pressed={showConfirmPassword}
                                        onClick={() =>
                                            setShowConfirmPassword((visible) => !visible)
                                        }
                                        className="h-10 shrink-0 rounded-l-none border-l-0 px-4 focus-visible:z-10"
                                    >
                                        {showConfirmPassword ? 'Hide' : 'Show'}
                                    </Button>
                                </div>
                                {errors.password_confirmation ? (
                                    <p
                                        id="register-confirm-password-error"
                                        className="mt-2 text-sm text-red-700"
                                        role="alert"
                                    >
                                        {errors.password_confirmation}
                                    </p>
                                ) : null}
                            </div>

                            <Button type="submit" size="lg" className="mt-2 w-full" disabled={processing}>
                                {processing ? 'Creating account...' : 'Create lecturer account'}
                            </Button>
                        </form>

                        <div className="my-3 flex items-center gap-3" aria-hidden="true">
                            <span className="h-px flex-1 bg-slate-200" />
                            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">or</span>
                            <span className="h-px flex-1 bg-slate-200" />
                        </div>
                        <Button asChild variant="outline" size="lg" className="w-full">
                            <a href={googleRegistrationUrl}>
                                <span
                                    aria-hidden="true"
                                    className="flex size-6 items-center justify-center rounded-full border border-slate-300 text-xs font-bold text-blue-950"
                                >
                                    G
                                </span>
                                Sign up with Google
                            </a>
                        </Button>
                        <p className="mt-2 text-center text-xs leading-4 text-slate-500">
                            New Google accounts are created as active Lecturer accounts after email verification.
                        </p>

                        <p className="mt-4 text-center text-sm text-slate-600">
                            Already have an account?{' '}
                            <Link
                                href="/login"
                                className="rounded-sm font-semibold text-blue-800 no-underline hover:text-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                            >
                                Return to Login
                            </Link>
                        </p>
                    </div>
                </section>
            </div>
        </main>
    );
}
