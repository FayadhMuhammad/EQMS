import { useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';

interface AuthUser {
    id: number;
    name: string;
    email: string;
    status: string;
    roles: string[];
}

export default function Welcome() {
    const { auth } = usePage<{ auth: { user: AuthUser | null } }>().props;
    const { post, processing } = useForm({});

    const handleLogout = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/logout');
    };

    return (
        <main className="flex flex-1 items-center justify-center bg-slate-100 px-6 py-12">
            <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
                <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">
                        EQMS
                    </p>
                    {auth?.user && (
                        <form onSubmit={handleLogout}>
                            <Button
                                type="submit"
                                variant="outline"
                                size="sm"
                                disabled={processing}
                            >
                                {processing ? 'Signing out...' : 'Sign out'}
                            </Button>
                        </form>
                    )}
                </div>
                <h1 className="mt-4 text-3xl font-bold text-slate-900">
                    Welcome to EQMS
                </h1>
                {auth?.user ? (
                    <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
                        <p className="font-medium text-slate-900">
                            Authenticated as: <span className="font-semibold">{auth.user.name}</span> ({auth.user.email})
                        </p>
                        <p className="mt-1">
                            Status: <span className="font-semibold capitalize">{auth.user.status}</span>
                        </p>
                        <p className="mt-1">
                            Assigned Roles: <span className="font-semibold">{auth.user.roles.length > 0 ? auth.user.roles.join(', ') : 'None'}</span>
                        </p>
                    </div>
                ) : (
                    <p className="mt-3 text-base text-slate-600">
                        The Next.js interface is connected to Laravel for
                        authentication, data, and protected academic workflows.
                    </p>
                )}
            </div>
        </main>
    );
}
