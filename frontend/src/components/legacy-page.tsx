'use client';

import dynamic from 'next/dynamic';
import { InertiaPageProvider, type InertiaPageData } from '@next/lib/inertia-compat';
import type { ComponentType } from 'react';

const pages: Record<string, ComponentType<Record<string, unknown>>> = {
    Landing: dynamic(() => import('../../../app/resources/js/Pages/Landing')),
    Welcome: dynamic(() => import('../../../app/resources/js/Pages/Welcome')),
    'Auth/Login': dynamic(() => import('../../../app/resources/js/Pages/Auth/Login')),
    'Auth/Register': dynamic(() => import('../../../app/resources/js/Pages/Auth/Register')),
    'Auth/ForgotPassword': dynamic(() => import('../../../app/resources/js/Pages/Auth/ForgotPassword')),
    'Auth/ResetPassword': dynamic(() => import('../../../app/resources/js/Pages/Auth/ResetPassword')),
    'Admin/Dashboard': dynamic(() => import('../../../app/resources/js/Pages/Admin/Dashboard')),
    'Admin/Courses/Index': dynamic(() => import('../../../app/resources/js/Pages/Admin/Courses/Index')),
    'Admin/Templates/Index': dynamic(() => import('../../../app/resources/js/Pages/Admin/Templates/Index')),
    'Admin/Templates/Edit': dynamic(() => import('../../../app/resources/js/Pages/Admin/Templates/Edit')),
    'Admin/Papers/Index': dynamic(() => import('../../../app/resources/js/Pages/Admin/Papers/Index'), {
        ssr: false,
        loading: () => <p className="p-6 text-sm text-slate-600">Loading paper editor…</p>,
    }),
    'Admin/Papers/Show': dynamic(() => import('../../../app/resources/js/Pages/Admin/Papers/Show')),
    'Lecturer/Questions/Index': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/Questions/Index')),
    'Lecturer/Questions/Create': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/Questions/Create'), {
        ssr: false,
        loading: () => <p className="p-6 text-sm text-slate-600">Loading question editor…</p>,
    }),
    'Lecturer/Examinations/Create': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/Examinations/Create'), {
        ssr: false,
        loading: () => <p className="p-6 text-sm text-slate-600">Loading examination builder…</p>,
    }),
    'Lecturer/Questions/Show': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/Questions/Show')),
    'Lecturer/ExamPapers/Index': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/ExamPapers/Index')),
    'Lecturer/ExamPapers/Edit': dynamic(() => import('../../../app/resources/js/Pages/Lecturer/ExamPapers/Edit'), {
        ssr: false,
        loading: () => <p className="p-6 text-sm text-slate-600">Loading exam paper builder…</p>,
    }),
    'Moderator/Dashboard': dynamic(() => import('@next/components/moderator-page')),
};

export function LegacyPage({ page }: { page: InertiaPageData }) {
    const Page = pages[page.component];
    if (!Page) throw new Error(`No Next.js page adapter is registered for Laravel component "${page.component}".`);

    return (
        <InertiaPageProvider page={page}>
            <Page {...page.props} />
        </InertiaPageProvider>
    );
}
