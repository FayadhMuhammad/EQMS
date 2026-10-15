import { Link, useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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
        <main className="flex flex-1 items-center justify-center bg-slate-100 px-4 py-12 text-slate-900 sm:px-6">
            <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-9">
                <Link href="/login" className="inline-flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-blue-950 text-sm font-bold text-white">EQ</span>
                    <span className="text-sm font-bold tracking-[0.16em] text-slate-950">EQMS</span>
                </Link>

                <header className="mt-8">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-800">Account recovery</p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Choose a new password</h1>
                    <p className="mt-3 text-sm leading-6 text-slate-600">Set a new password for your EQMS account.</p>
                </header>

                <form onSubmit={submit} className="mt-6 space-y-5">
                    <div>
                        <Label htmlFor="reset-email" className="text-sm font-medium text-slate-800">Email address</Label>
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
                        {errors.email && <p id="reset-email-error" className="mt-2 text-sm text-red-700" role="alert">{errors.email}</p>}
                    </div>

                    <div>
                        <Label htmlFor="reset-password" className="text-sm font-medium text-slate-800">New password</Label>
                        <Input
                            id="reset-password"
                            type="password"
                            autoComplete="new-password"
                            required
                            minLength={8}
                            value={data.password}
                            onChange={(event) => setData('password', event.target.value)}
                            aria-invalid={Boolean(errors.password)}
                            aria-describedby={errors.password ? 'reset-password-error' : undefined}
                            className="mt-2"
                        />
                        {errors.password && <p id="reset-password-error" className="mt-2 text-sm text-red-700" role="alert">{errors.password}</p>}
                    </div>

                    <div>
                        <Label htmlFor="reset-password-confirmation" className="text-sm font-medium text-slate-800">Confirm new password</Label>
                        <Input
                            id="reset-password-confirmation"
                            type="password"
                            autoComplete="new-password"
                            required
                            minLength={8}
                            value={data.password_confirmation}
                            onChange={(event) => setData('password_confirmation', event.target.value)}
                            aria-invalid={Boolean(errors.password_confirmation)}
                            aria-describedby={errors.password_confirmation ? 'reset-password-confirmation-error' : undefined}
                            className="mt-2"
                        />
                        {errors.password_confirmation && <p id="reset-password-confirmation-error" className="mt-2 text-sm text-red-700" role="alert">{errors.password_confirmation}</p>}
                    </div>

                    <Button type="submit" size="lg" className="w-full" disabled={processing}>
                        {processing ? 'Updating password...' : 'Reset password'}
                    </Button>
                </form>

                <p className="mt-6 text-center text-sm text-slate-600">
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
