import { Link, useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ForgotPasswordProps {
    [key: string]: unknown;
    flash: {
        status?: string | null;
    };
}

export default function ForgotPassword() {
    const { flash } = usePage<ForgotPasswordProps>().props;
    const { data, setData, post, processing, errors } = useForm({ username: '', email: '' });

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/forgot-password');
    };

    return (
        <main className="flex flex-1 items-center justify-center bg-slate-100 px-4 py-6 text-slate-900 sm:px-6 sm:py-8">
            <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
                <Link href="/login" className="inline-flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-blue-950 text-sm font-bold text-white">EQ</span>
                    <span className="text-sm font-bold tracking-[0.16em] text-slate-950">EQMS</span>
                </Link>

                <header className="mt-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-800">Account recovery</p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Forgot password?</h1>
                    <p className="mt-2 text-sm leading-5 text-slate-600">
                        Enter your EQMS username and email to receive reset instructions.
                    </p>
                </header>

                {flash?.status && (
                    <div className="mt-6 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm leading-5 text-blue-950" role="status" aria-live="polite">
                        {flash.status}
                    </div>
                )}

                <form onSubmit={submit} className="mt-6 space-y-5">
                    <div>
                        <Label htmlFor="recovery-username" className="text-sm font-medium text-slate-800">Username</Label>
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
                            placeholder="Your EQMS username"
                            className="mt-2"
                        />
                        {errors.username && <p id="recovery-username-error" className="mt-2 text-sm text-red-700" role="alert">{errors.username}</p>}
                    </div>
                    <div>
                        <Label htmlFor="recovery-email" className="text-sm font-medium text-slate-800">Email address</Label>
                        <Input
                            id="recovery-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={data.email}
                            onChange={(event) => setData('email', event.target.value)}
                            aria-invalid={Boolean(errors.email)}
                            aria-describedby={errors.email ? 'recovery-email-error' : undefined}
                            placeholder="name@example.edu"
                            className="mt-2"
                        />
                        {errors.email && <p id="recovery-email-error" className="mt-2 text-sm text-red-700" role="alert">{errors.email}</p>}
                    </div>

                    <Button type="submit" size="lg" className="w-full" disabled={processing}>
                        {processing ? 'Sending...' : 'Send Reset Link'}
                    </Button>
                </form>

                <p className="mt-5 text-center text-sm text-slate-600">
                    Remembered your password?{' '}
                    <Link
                        href="/login"
                        className="rounded-sm font-semibold text-blue-800 no-underline hover:text-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                    >
                        Return to Login
                    </Link>
                </p>
            </section>
        </main>
    );
}
