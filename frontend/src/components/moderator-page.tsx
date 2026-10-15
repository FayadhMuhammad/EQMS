'use client';

import { useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';

export default function ModeratorPage() {
    const { props: { message } } = usePage<{ message: string }>();
    const { post, processing } = useForm({});

    function logout(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        post('/logout');
    }

    return (
        <main className="flex flex-1 items-center justify-center px-5 py-16">
            <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
                <p className="text-sm font-semibold uppercase tracking-wider text-blue-800">EQMS</p>
                <h1 className="mt-2 text-2xl font-bold text-slate-950">Moderator access</h1>
                <p className="mt-4 text-slate-600">{message}</p>
                <form onSubmit={logout} className="mt-7">
                    <button type="submit" disabled={processing} className="rounded-full bg-blue-950 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-900 active:translate-y-px disabled:opacity-60">
                        {processing ? 'Signing out...' : 'Sign out'}
                    </button>
                </form>
            </section>
        </main>
    );
}
