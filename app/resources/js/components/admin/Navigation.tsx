import { Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';

interface AdminPageProps {
    [key: string]: unknown;
    auth: {
        user: {
            name: string;
        } | null;
    };
    url: string;
}

const links = [
    { label: 'Dashboard', href: '/admin/dashboard' },
    { label: 'Courses', href: '/admin/courses' },
    { label: 'Templates', href: '/admin/templates' },
    { label: 'Papers', href: '/admin/papers' },
];

export function AdminNavigation() {
    const {
        props: { auth },
        url,
    } = usePage<AdminPageProps>();
    const { post, processing } = useForm({});
    const [open, setOpen] = useState(false);

    const logout = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/logout');
    };

    return (
        <>
            <button type="button" className="eqms-sidebar-toggle" aria-expanded={open} aria-controls="admin-sidebar" onClick={() => setOpen(!open)}>
                {open ? 'Close menu' : 'Open menu'}
            </button>
            {open && <button type="button" className="eqms-sidebar-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />}
            <aside id="admin-sidebar" className={`eqms-sidebar ${open ? 'eqms-sidebar-open' : ''}`}>
                <Link href="/admin/dashboard" className="eqms-sidebar-brand" onClick={() => setOpen(false)}>
                    <span className="eqms-sidebar-mark">EQ</span>
                    <span><strong>EQMS</strong><small>Administrator workspace</small></span>
                </Link>
                <nav aria-label="Administrator navigation" className="eqms-sidebar-nav">
                    <p className="eqms-sidebar-label">Workspace</p>
                    {links.map((link) => {
                        const active = url === link.href || (link.href !== '/admin/dashboard' && url.startsWith(`${link.href}/`));
                        return (
                            <Link key={link.href} href={link.href} aria-current={active ? 'page' : undefined}
                                className={`eqms-sidebar-link ${active ? 'eqms-sidebar-link-active' : ''}`} onClick={() => setOpen(false)}>
                                {link.label}
                            </Link>
                        );
                    })}
                </nav>
                <div className="eqms-sidebar-account">
                    <div className="eqms-sidebar-user">
                        <span className="eqms-sidebar-avatar">{auth.user?.name?.trim().charAt(0).toUpperCase() || 'U'}</span>
                        <span><strong>{auth.user?.name}</strong><small>Administrator</small></span>
                    </div>
                    <form onSubmit={logout}>
                        <Button type="submit" variant="outline" size="sm" disabled={processing} className="w-full rounded-lg text-[var(--charcoal)] hover:text-[var(--charcoal)]">
                            {processing ? 'Signing out...' : 'Sign out'}
                        </Button>
                    </form>
                </div>
            </aside>
        </>
    );
}
