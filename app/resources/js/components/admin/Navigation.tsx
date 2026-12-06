import { usePage } from '@inertiajs/react';

import { WorkspaceNavigation, type WorkspaceLink } from '@/components/WorkspaceNavigation';

interface AdminPageProps {
    [key: string]: unknown;
    auth: {
        user: {
            name: string;
        } | null;
    };
    url: string;
}

export function AdminNavigation() {
    const {
        props: { auth },
        url,
    } = usePage<AdminPageProps>();

    const links: WorkspaceLink[] = [
        { label: 'Dashboard', href: '/admin/dashboard', active: url === '/admin/dashboard', icon: 'dashboard' },
        { label: 'Courses', href: '/admin/courses', active: url.startsWith('/admin/courses'), icon: 'courses' },
        { label: 'Templates', href: '/admin/templates', active: url.startsWith('/admin/templates'), icon: 'templates' },
        { label: 'Papers', href: '/admin/papers', active: url.startsWith('/admin/papers'), icon: 'papers' },
    ];

    return (
        <WorkspaceNavigation
            workspaceLabel="Administrator workspace"
            roleLabel="Administrator"
            userName={auth.user?.name ?? 'User'}
            links={links}
        />
    );
}
