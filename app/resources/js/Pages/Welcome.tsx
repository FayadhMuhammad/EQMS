import { useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { EqmsMark } from '@/components/EqmsMark';
import { useLocale } from '@/components/LocaleContext';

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
    const { t } = useLocale();

    const handleLogout = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/logout');
    };

    return (
        <main className="flex flex-1 items-center justify-center bg-background px-6 py-12">
            <div className="w-full max-w-xl rounded-2xl border border-border bg-surface p-8 shadow-[var(--surface-shadow)]">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                        <EqmsMark idPrefix="welcome" className="size-7 text-ink" />
                        <span>EQMS</span>
                    </div>
                    {auth?.user && (
                        <form onSubmit={handleLogout}>
                            <Button
                                type="submit"
                                variant="outline"
                                size="sm"
                                disabled={processing}
                            >
                                {processing ? t('Signing out...') : t('Sign out')}
                            </Button>
                        </form>
                    )}
                </div>
                <h1 className="mt-4 text-3xl font-bold text-navy">
                    {t('Welcome to EQMS')}
                </h1>
                {auth?.user ? (
                    <div className="mt-4 rounded-lg bg-background p-4 text-sm text-ink">
                        <p className="font-medium text-ink">
                            {t('Authenticated as:')} <span className="font-semibold">{auth.user.name}</span> ({auth.user.email})
                        </p>
                        <p className="mt-1">
                            {t('Status:')} <span className="font-semibold capitalize">{auth.user.status}</span>
                        </p>
                        <p className="mt-1">
                            {t('Assigned Roles:')} <span className="font-semibold">{auth.user.roles.length > 0 ? auth.user.roles.join(', ') : t('None')}</span>
                        </p>
                    </div>
                ) : (
                    <p className="mt-3 text-base text-muted-text">
                        {t('The Next.js interface is connected to Laravel for authentication, data, and protected academic workflows.')}
                    </p>
                )}
            </div>
        </main>
    );
}
