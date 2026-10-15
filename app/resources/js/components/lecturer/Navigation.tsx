import { Link, useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

interface LecturerPageProps {
    [key: string]: unknown;
    auth: {
        user: {
            name: string;
            email: string;
            roles: string[];
        } | null;
    };
}

export function LecturerNavigation() {
    const {
        props: { auth },
        url,
    } = usePage<LecturerPageProps>();
    const { post, processing } = useForm({});
    const [open, setOpen] = useState(false);

    const handleLogout = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/logout');
    };

    const links = [
        { label: 'Question Bank', href: '/lecturer/questions', active: url === '/lecturer/questions' },
        { label: 'Add Question', href: '/lecturer/questions/create', active: url === '/lecturer/questions/create' },
        { label: 'Exam Papers', href: '/lecturer/exam-papers', active: url.startsWith('/lecturer/exam-papers') },
    ];

    return (
        <>
            <button type="button" className="eqms-sidebar-toggle" aria-expanded={open} aria-controls="lecturer-sidebar" onClick={() => setOpen(!open)}>
                {open ? 'Close menu' : 'Open menu'}
            </button>
            {open && <button type="button" className="eqms-sidebar-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />}
            <aside id="lecturer-sidebar" className={`eqms-sidebar ${open ? 'eqms-sidebar-open' : ''}`}>
                <Link href="/lecturer/questions" className="eqms-sidebar-brand" onClick={() => setOpen(false)}>
                    <span className="eqms-sidebar-mark">EQ</span>
                    <span><strong>EQMS</strong><small>Lecturer workspace</small></span>
                </Link>
                <nav aria-label="Lecturer navigation" className="eqms-sidebar-nav">
                    <p className="eqms-sidebar-label">Workspace</p>
                    {links.map((link) => (
                        <Link key={link.href} href={link.href} aria-current={link.active ? 'page' : undefined}
                            className={`eqms-sidebar-link ${link.active ? 'eqms-sidebar-link-active' : ''}`} onClick={() => setOpen(false)}>
                            {link.label}
                        </Link>
                    ))}
                </nav>
                <div className="eqms-sidebar-account">
                    <div className="eqms-sidebar-user">
                        <span className="eqms-sidebar-avatar">{auth.user?.name?.trim().charAt(0).toUpperCase() || 'U'}</span>
                        <span><strong>{auth.user?.name}</strong><small>Lecturer</small></span>
                    </div>
                    <form onSubmit={handleLogout}>
                        <Button type="submit" variant="outline" size="sm" disabled={processing} className="w-full rounded-lg text-[var(--charcoal)] hover:text-[var(--charcoal)]">
                            {processing ? 'Signing out...' : 'Sign out'}
                        </Button>
                    </form>
                </div>
            </aside>
        </>
    );
}
