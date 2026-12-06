import { usePage } from '@inertiajs/react';

import { WorkspaceNavigation, type WorkspaceLink } from '@/components/WorkspaceNavigation';

interface LecturerPageProps {
    [key: string]: unknown;
    auth: {
        user: {
            name: string;
            email: string;
            roles: string[];
        } | null;
    };
    url: string;
}

export function LecturerNavigation() {
    const {
        props: { auth },
        url,
    } = usePage<LecturerPageProps>();

    const links: WorkspaceLink[] = [
        { label: 'Dashboard', href: '/lecturer/dashboard', active: url === '/lecturer/dashboard', icon: 'dashboard' },
        { label: 'Question Bank', href: '/lecturer/questions', active: url === '/lecturer/questions', icon: 'questions' },
        { label: 'Add Question', href: '/lecturer/questions/create', active: url === '/lecturer/questions/create', icon: 'add' },
        { label: 'Exam Papers', href: '/lecturer/exam-papers', active: url.startsWith('/lecturer/exam-papers'), icon: 'papers' },
    ];

    return (
        <WorkspaceNavigation
            workspaceLabel="Lecturer workspace"
            roleLabel="Lecturer"
            userName={auth.user?.name ?? 'User'}
            links={links}
        />
    );
}
