import { Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/ui/select-field';

const googleLoginUrl = process.env.NODE_ENV === 'development'
    ? 'http://127.0.0.1:3000/auth/google/redirect'
    : '/auth/google/redirect';

interface FlashProps {
    status?: string | null;
    success?: string | null;
    error?: string | null;
}

export default function Login() {
    const { flash } = usePage<{ flash: FlashProps }>().props;
    const [showPassword, setShowPassword] = useState(false);

    const { data, setData, post, processing, errors, reset } = useForm({
        username: '',
        password: '',
        role: 'lecturer',
        remember: false,
    });

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/login', {
            onFinish: () => reset('password'),
        });
    };

    const activeNotice = flash?.status || flash?.success;

    return (
        <main className="auth-page flex flex-1 items-center justify-center px-4 py-8 font-sans antialiased text-slate-900 sm:px-6 sm:py-10">
            <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-900/5 bg-white shadow-[0_20px_50px_rgba(30,58,95,0.08)] md:grid-cols-[0.9fr_1.1fr]">
                <aside className="relative isolate flex flex-col justify-between overflow-hidden bg-gradient-to-br from-sky-50 via-white to-emerald-50/70 px-6 py-7 text-slate-900 sm:px-9 sm:py-9 lg:px-11 lg:py-11">
                    <div className="relative z-10">
                        <Link
                            href="/"
                            aria-label="Back to landing"
                            title="Back to landing"
                            className="-ml-6 inline-flex size-10 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-white/80 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-700 sm:-ml-9 lg:-ml-11"
                        >
                            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="size-5">
                                <path d="M12.5 4.5 7 10l5.5 5.5M7.5 10H17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </Link>
                        <div className="mt-7 flex items-center gap-3">
                            <span
                                aria-hidden="true"
                                className="flex size-10 items-center justify-center rounded-xl bg-blue-950 text-xs font-bold tracking-wide text-white shadow-sm"
                            >
                                EQ
                            </span>
                            <p className="text-xl font-bold tracking-[0.12em] text-slate-950 sm:text-2xl">EQMS</p>
                        </div>
                        <p className="mt-7 text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">
                            Academic assessment workspace
                        </p>
                        <h1 className="mt-3 max-w-sm text-3xl font-bold leading-tight tracking-tight text-slate-900 sm:text-4xl">
                            Exam Question Management System
                        </h1>
                        <p className="mt-4 max-w-sm text-sm font-medium leading-relaxed text-slate-600">
                            Create, review, and prepare examination questions in one workspace.
                        </p>
                    </div>

                    <p className="relative z-10 mt-8 border-t border-slate-900/10 pt-4 text-xs font-medium leading-relaxed text-slate-600">
                        Access is intended for authorized academic staff.
                    </p>
                </aside>

                <section className="flex items-center justify-center px-5 py-8 sm:px-9 sm:py-10 lg:px-12 lg:py-12">
                    <div className="w-full max-w-md">
                        <header className="mb-7">
                            <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                                Welcome back
                            </h2>
                            <p className="mt-3 text-sm font-medium leading-relaxed text-slate-600">
                                Sign in to continue to your EQMS workspace.
                            </p>
                        </header>

                        {activeNotice && (
                            <div
                                className="mb-5 rounded-xl border border-blue-200/70 bg-blue-50/80 px-4 py-3 text-sm font-medium leading-relaxed text-blue-950"
                                role="status"
                                aria-live="polite"
                            >
                                {activeNotice}
                            </div>
                        )}

                        {flash?.error && (
                            <div
                                className="mb-5 rounded-xl border border-red-200/70 bg-red-50/80 px-4 py-3 text-sm font-medium leading-relaxed text-red-950"
                                role="alert"
                            >
                                {flash.error}
                            </div>
                        )}

                        <form className="space-y-5" onSubmit={handleSubmit} noValidate>
                            <div>
                                <Label
                                    htmlFor="role"
                                    className="mb-2 block text-sm font-medium leading-relaxed text-slate-600"
                                >
                                    Sign in as
                                </Label>
                                <SelectField
                                    id="role"
                                    name="role"
                                    value={data.role}
                                    onChange={(event) => setData('role', event.target.value)}
                                    aria-invalid={Boolean(errors.role)}
                                    aria-describedby={errors.role ? 'role-error' : undefined}
                                >
                                    <option value="lecturer">Lecturer</option>
                                    <option value="admin">Administrator</option>
                                </SelectField>
                                {errors.role ? (
                                    <p id="role-error" className="mt-2 text-sm font-medium leading-relaxed text-red-700" role="alert">
                                        {errors.role}
                                    </p>
                                ) : null}
                            </div>

                            <div>
                                <Label
                                    htmlFor="username"
                                    className="mb-2 block text-sm font-medium leading-relaxed text-slate-600"
                                >
                                    Username or Email
                                </Label>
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
                                    placeholder="Enter your username or email"
                                    className="h-12"
                                />
                                {errors.username ? (
                                    <p
                                        id="username-error"
                                        className="mt-2 text-sm font-medium leading-relaxed text-red-700"
                                        role="alert"
                                    >
                                        {errors.username}
                                    </p>
                                ) : null}
                            </div>

                            <div>
                                <Label
                                    htmlFor="password"
                                    className="mb-2 block text-sm font-medium leading-relaxed text-slate-600"
                                >
                                    Password
                                </Label>
                                <div className={`flex overflow-hidden rounded-xl border bg-slate-50/80 transition-all focus-within:bg-white focus-within:ring-4 focus-within:ring-slate-900/5 ${
                                    errors.password
                                        ? 'border-red-300 focus-within:border-red-400 focus-within:ring-red-900/5'
                                        : 'border-slate-200/80 focus-within:border-slate-400'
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
                                        className="h-12 min-w-0 rounded-none border-0 bg-transparent px-4 shadow-none hover:border-0 focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0"
                                        placeholder="Enter your password"
                                    />
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        aria-pressed={showPassword}
                                        onClick={() => setShowPassword((visible) => !visible)}
                                        className="h-auto shrink-0 rounded-none border-0 bg-transparent px-4 shadow-none hover:translate-y-0 hover:bg-slate-100 focus-visible:z-10 focus-visible:ring-0"
                                    >
                                        {showPassword ? 'Hide' : 'Show'}
                                    </Button>
                                </div>
                                {errors.password ? (
                                    <p
                                        id="password-error"
                                        className="mt-2 text-sm font-medium leading-relaxed text-red-700"
                                        role="alert"
                                    >
                                        {errors.password}
                                    </p>
                                ) : null}
                            </div>

                            <div className="flex items-center justify-between gap-4">
                                <Label
                                    htmlFor="remember"
                                    className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-600"
                                >
                                    <Input
                                        id="remember"
                                        name="remember"
                                        type="checkbox"
                                        checked={data.remember}
                                        onChange={(event) => setData('remember', event.target.checked)}
                                        className="size-4 rounded border-slate-300 accent-blue-900 focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
                                    />
                                    Remember me
                                </Label>
                                <Button
                                    asChild
                                    variant="link"
                                    size="link"
                                    className="rounded-md text-sm font-medium text-blue-800 no-underline hover:text-blue-950 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
                                >
                                    <Link href="/forgot-password">Forgot password?</Link>
                                </Button>
                            </div>

                            <Button type="submit" size="lg" className="w-full bg-slate-900 font-medium text-white shadow-sm hover:bg-slate-800 hover:shadow hover:shadow-slate-900/10" disabled={processing}>
                                {processing ? 'Signing in...' : 'Sign in'}
                            </Button>

                            <Button asChild variant="outline" size="lg" className="w-full border-slate-200/80 bg-white font-medium text-slate-700 shadow-none hover:bg-slate-50">
                                <a href={googleLoginUrl}>
                                    <span
                                        aria-hidden="true"
                                        className="flex size-6 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-xs font-bold text-blue-950"
                                    >
                                        G
                                    </span>
                                    Continue with Google
                                </a>
                            </Button>
                            <p className="text-center text-xs font-medium leading-relaxed text-slate-600">
                                Google sign-in creates new accounts with the Lecturer role.
                            </p>
                        </form>

                        <p className="mt-7 text-center text-sm font-medium leading-relaxed text-slate-600">
                            New to EQMS?{' '}
                            <Button
                                asChild
                                variant="link"
                                size="link"
                                className="rounded-md font-semibold text-blue-800 no-underline hover:text-blue-950 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
                            >
                                <Link href="/register">Create an account</Link>
                            </Button>
                        </p>
                    </div>
                </section>
            </div>
        </main>
    );
}
