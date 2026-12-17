'use client';

import dynamic from 'next/dynamic';
import { InertiaPageProvider, usePage, type InertiaPageData } from '@next/lib/inertia-compat';
import type { ComponentType } from 'react';
import { useLocale } from '@/components/LocaleContext';

function PageLoading({ message }: { message: string }) {
    const { t } = useLocale();
    return <p className="p-6 text-sm text-muted-text">{t(message)}</p>;
}

const pages: Record<string, ComponentType<Record<string, unknown>>> = {
    Landing: dynamic(() => import('../../../app/resources/js/Pages/Landing')),
    Welcome: dynamic(() => import('../../../app/resources/js/Pages/Welcome')),
    'Auth/Login': dynamic(() => import('../../../app/resources/js/Pages/Auth/Login')),
    'Auth/Register': dynamic(() => import('../../../app/resources/js/Pages/Auth/Register')),
    'Auth/ForgotPassword': dynamic(() => import('../../../app/resources/js/Pages/Auth/ForgotPassword')),
    'Auth/ResetPassword': dynamic(() => import('../../../app/resources/js/Pages/Auth/ResetPassword')),
    'Admin/Dashboard': dynamic(() => import('../../../app/resources/js/Pages/Admin/Dashboard')),
    'Admin/Courses/Index': dynamic(() => import('../../../app/resources/js/Pages/Admin/Courses/Index')),
    'Admin/Templates/Index': dynamic(() => import('../../../app/resources/js/Pages/Admin/Templates/Index'), {
        loading: () => <PageLoading message="Loading templates…" />,
    }),
    'Admin/Templates/Create': dynamic(() => import('../../../app/resources/js/Pages/Admin/Templates/Create'), {
        loading: () => <PageLoading message="Preparing template canvas…" />,
    }),
    'Admin/Templates/Edit': dynamic(() => import('../../../app/resources/js/Pages/Admin/Templates/Edit'), {
        loading: () => <PageLoading message="Loading template editor…" />,
    }),
    'Admin/Papers/Index': dynamic(() => import('../../../app/resources/js/Pages/Admin/Papers/Index'), {
        ssr: false,
        loading: () => <PageLoading message="Loading paper editor…" />,
    }),
    'Lecturer/Questions/Index': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/Questions/Index')),
    'Lecturer/Questions/Create': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/Questions/Create'), {
        ssr: false,
        loading: () => <PageLoading message="Loading question editor…" />,
    }),
    'Lecturer/Examinations/Create': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/Examinations/Create'), {
        ssr: false,
        loading: () => <PageLoading message="Loading examination builder…" />,
    }),
    'Lecturer/Questions/Show': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/Questions/Show')),
    'Lecturer/Dashboard': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/Dashboard')),
    'Lecturer/ExamPapers/Index': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/ExamPapers/Index')),
    'Lecturer/ExamPapers/Edit': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/ExamPapers/Edit'), {
        ssr: false,
        loading: () => <PageLoading message="Loading exam paper builder…" />,
    }),
    'Moderator/ReviewQueue': dynamic(() => import('../../../app/resources/js/Pages/Moderator/ReviewQueue')),
    'Moderator/PaperReviewQueue': dynamic(() => import('../../../app/resources/js/Pages/Moderator/PaperReviewQueue')),
    'Moderator/Assignments': dynamic(() => import('../../../app/resources/js/Pages/Moderator/Assignments')),
};

function CurrentLegacyPage() {
    const page = usePage();
    const Page = pages[page.component];
    if (!Page) throw new Error(`No Next.js page adapter is registered for Laravel component "${page.component}".`);

    return <Page {...page.props} />;
}

export function LegacyPage({ page }: { page: InertiaPageData }) {
    return (
        <InertiaPageProvider page={page}>
            <CurrentLegacyPage />
        </InertiaPageProvider>
    );
}
