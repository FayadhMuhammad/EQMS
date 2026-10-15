import { Link, usePage } from '@inertiajs/react';

import { AdminNavigation } from '@/components/admin/Navigation';
import { Button } from '@/components/ui/button';

interface DashboardProps {
    [key: string]: unknown;
    summary: {
        templates: number;
        courses: number;
        topics: number;
        clos: number;
        questions: number;
        lecturers: number;
        papersGenerated: number;
        lastGeneratedAt: string | null;
    };
    analytics: {
        generatedTrend: { label: string; date: string; value: number }[];
        paperStatuses: { label: string; value: number }[];
        questionsByCourse: { label: string; value: number }[];
    };
    template: {
        id: number;
        name: string;
        version: number | null;
        status: string | null;
        updatedAt: string | null;
        editor: string | null;
        settings: { label: string; value: string }[];
        previewUrl: string | null;
        versions: {
            id: number;
            number: number;
            status: string;
            updatedAt: string | null;
            editor: string | null;
            isCurrent: boolean;
            previewUrl: string | null;
        }[];
    } | null;
    flash: { error?: string | null };
}

function formatDate(value: string | null): string {
    if (!value) return 'Date unavailable';

    const normalizedValue = value.includes(' ')
        ? `${value.replace(' ', 'T')}Z`
        : value.length === 10
            ? `${value}T00:00:00Z`
            : value;
    const date = new Date(normalizedValue);
    if (Number.isNaN(date.getTime())) return 'Date unavailable';

    return new Intl.DateTimeFormat('en-MY', {
        dateStyle: 'medium',
        timeZone: 'UTC',
    }).format(date);
}

export default function Dashboard() {
    const { summary, analytics, template, flash } = usePage<DashboardProps>().props;
    const cards = [
        { label: 'Templates', value: summary.templates, detail: 'Available examination templates' },
        {
            label: 'Courses',
            value: summary.courses,
            detail: `${summary.topics} topics, ${summary.clos} CLOs`,
        },
        {
            label: 'Questions',
            value: summary.questions,
            detail: `${summary.lecturers} contributing lecturers`,
        },
        {
            label: 'Papers Generated',
            value: summary.papersGenerated,
            detail: summary.lastGeneratedAt
                ? `Latest: ${formatDate(summary.lastGeneratedAt)}`
                : 'No papers generated yet',
        },
    ];
    const trendMax = Math.max(...analytics.generatedTrend.map((item) => item.value), 1);
    const courseMax = Math.max(...analytics.questionsByCourse.map((item) => item.value), 1);
    const statusTotal = analytics.paperStatuses.reduce((total, item) => total + item.value, 0);

    return (
        <main className="min-h-full flex-1 bg-slate-100 text-slate-900">
            <AdminNavigation />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <header className="mb-6">
                    <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Dashboard</h1>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                        The paper format and question bank at a glance.
                    </p>
                </header>

                {flash?.error && (
                    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="alert">
                        {flash.error}
                    </div>
                )}

                <section aria-label="EQMS summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {cards.map((card) => (
                        <article key={card.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_12px_30px_rgba(15,23,42,0.05)]">
                            <h2 className="text-xs font-medium text-slate-600">{card.label}</h2>
                            <p className="mt-2 text-4xl font-semibold tracking-tight text-slate-950">{card.value}</p>
                            <p className="mt-1 text-xs text-slate-500">{card.detail}</p>
                        </article>
                    ))}
                </section>

                <section aria-label="Dashboard analytics" className="mt-5 grid gap-5 lg:grid-cols-[1.45fr_0.85fr]">
                    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_12px_30px_rgba(15,23,42,0.05)] sm:p-6">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Activity</p>
                                <h2 className="mt-1 text-lg font-semibold text-slate-950">Generated papers</h2>
                            </div>
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">Last 7 days</span>
                        </div>
                        <div className="mt-6 flex h-48 items-end gap-2 sm:gap-4">
                            {analytics.generatedTrend.map((item) => (
                                <div key={item.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                                    <span className="text-xs font-semibold text-slate-700">{item.value || ''}</span>
                                    <div className="flex h-36 w-full items-end rounded-lg bg-slate-100 px-1.5">
                                        <div
                                            className="w-full rounded-md bg-blue-800 transition-[height] duration-500"
                                            style={{ height: `${Math.max((item.value / trendMax) * 100, item.value ? 8 : 2)}%` }}
                                            title={`${item.value} paper${item.value === 1 ? '' : 's'} on ${item.date}`}
                                        />
                                    </div>
                                    <span className="text-[11px] font-medium text-slate-500">{item.label}</span>
                                </div>
                            ))}
                        </div>
                    </article>

                    <article className="rounded-2xl border border-slate-200 bg-slate-950 p-5 text-white shadow-[0_12px_30px_rgba(15,23,42,0.12)] sm:p-6">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-300">Portfolio</p>
                                <h2 className="mt-1 text-lg font-semibold">Paper status</h2>
                            </div>
                            <span className="text-2xl font-semibold">{statusTotal}</span>
                        </div>
                        <div className="mt-7 space-y-5">
                            {analytics.paperStatuses.length > 0 ? analytics.paperStatuses.map((item, index) => (
                                <div key={item.label}>
                                    <div className="mb-2 flex justify-between gap-3 text-xs">
                                        <span className="text-slate-300">{item.label}</span>
                                        <span className="font-semibold text-white">{item.value}</span>
                                    </div>
                                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                                        <div
                                            className={`h-full rounded-full ${index === 0 ? 'bg-blue-400' : 'bg-amber-300'}`}
                                            style={{ width: `${statusTotal ? (item.value / statusTotal) * 100 : 0}%` }}
                                        />
                                    </div>
                                </div>
                            )) : <p className="text-sm text-slate-400">No examination papers yet.</p>}
                        </div>
                    </article>
                </section>

                <section aria-labelledby="course-activity-heading" className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_12px_30px_rgba(15,23,42,0.05)] sm:p-6">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Question bank</p>
                            <h2 id="course-activity-heading" className="mt-1 text-lg font-semibold text-slate-950">Questions by course</h2>
                        </div>
                        <Link href="/admin/courses" className="text-sm font-semibold text-blue-800 underline-offset-4 hover:underline">View courses</Link>
                    </div>
                    {analytics.questionsByCourse.length > 0 ? (
                        <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                            {analytics.questionsByCourse.map((item) => (
                                <div key={item.label}>
                                    <div className="mb-2 flex items-center justify-between text-xs">
                                        <span className="font-semibold text-slate-700">{item.label}</span>
                                        <span className="text-slate-500">{item.value} questions</span>
                                    </div>
                                    <div className="h-3 rounded-full bg-slate-100">
                                        <div className="h-3 rounded-full bg-blue-200" style={{ width: `${Math.max((item.value / courseMax) * 100, 4)}%` }} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : <p className="mt-5 text-sm text-slate-600">No accessible questions are available yet.</p>}
                </section>

                <section aria-labelledby="default-template-heading" className="mt-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 id="default-template-heading" className="text-lg font-semibold text-slate-950">
                                    Default paper format
                                </h2>
                                {template?.status && (
                                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                        template.status === 'Approved'
                                            ? 'bg-blue-50 text-blue-900'
                                            : 'bg-slate-100 text-slate-700'
                                    }`}>
                                        {template.status}
                                    </span>
                                )}
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {template?.previewUrl ? (
                                <Button asChild type="button" variant="outline" size="sm">
                                    <a href={template.previewUrl} target="_blank" rel="noreferrer">Preview PDF</a>
                                </Button>
                            ) : (
                                <Button type="button" variant="outline" size="sm" disabled title="No completed PDF exists for this template version yet.">
                                    Preview PDF
                                </Button>
                            )}
                            <Button asChild type="button" size="sm">
                                <Link href={template ? `/admin/templates/${template.id}/edit` : '/admin/templates'}>
                                    Edit Template
                                </Link>
                            </Button>
                        </div>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                        PDF previews are completed examination papers generated with the recorded template version.
                    </p>

                    {template ? (
                        <>
                            <div className="mt-4">
                                <h3 className="text-sm font-semibold text-slate-900">
                                    {template.name}
                                    {template.version !== null && (
                                        <span className="ml-1 font-normal text-slate-600">Version {template.version}</span>
                                    )}
                                </h3>
                                <p className="mt-1 text-xs text-slate-500">
                                    {template.updatedAt ? formatDate(template.updatedAt) : 'Date unavailable'}
                                    {template.editor ? `, updated by ${template.editor}` : ''}
                                </p>
                            </div>

                            {template.settings.length > 0 ? (
                                <dl className="mt-4 grid gap-4 border-b border-slate-100 pb-4 sm:grid-cols-2 lg:grid-cols-4">
                                    {template.settings.map((setting) => (
                                        <div key={setting.label} className="min-w-0">
                                            <dt className="text-xs font-medium text-slate-500">{setting.label}</dt>
                                            <dd className="mt-1 break-words text-sm text-slate-800">{setting.value || 'Not set'}</dd>
                                        </div>
                                    ))}
                                </dl>
                            ) : (
                                <p className="mt-4 border-b border-slate-100 pb-4 text-sm text-slate-600">
                                    No formatting settings are stored for this template.
                                </p>
                            )}

                            <div className="pt-4">
                                <h3 className="text-sm font-semibold text-slate-900">Version history</h3>
                                {template.versions.length > 0 ? (
                                    <ol className="mt-2 divide-y divide-slate-100">
                                        {template.versions.map((version) => (
                                            <li key={version.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1">
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <p className="text-sm font-medium text-slate-900">Version {version.number}</p>
                                                        {version.isCurrent && (
                                                            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-900">
                                                                Current
                                                            </span>
                                                        )}
                                                        <span className="text-xs text-slate-500">{version.status}</span>
                                                    </div>
                                                    <p className="mt-1 text-xs text-slate-500">
                                                        {formatDate(version.updatedAt)}
                                                        {version.editor ? `, ${version.editor}` : ''}
                                                    </p>
                                                </div>
                                                {version.previewUrl ? (
                                                    <a
                                                        href={version.previewUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="text-sm font-medium text-blue-800 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                                                    >
                                                        Preview
                                                    </a>
                                                ) : (
                                                    <span className="text-xs text-slate-400">No PDF available</span>
                                                )}
                                            </li>
                                        ))}
                                    </ol>
                                ) : (
                                    <p className="mt-2 text-sm text-slate-600">No template versions are available.</p>
                                )}
                            </div>
                            <p className="mt-3 text-xs text-slate-500">
                                Template editing is not configured yet. Existing generated papers keep their recorded template version.
                            </p>
                        </>
                    ) : (
                        <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
                            <p className="text-sm font-medium text-slate-800">No default examination template is configured.</p>
                            <p className="mt-1 text-sm text-slate-600">
                                Create a template definition to configure examination paper versions.
                            </p>
                        </div>
                    )}

                    <nav aria-label="Dashboard shortcuts" className="mt-5 flex flex-wrap gap-3 border-t border-slate-100 pt-4">
                        <Link href="/admin/courses" className="text-sm font-medium text-blue-800 underline-offset-4 hover:underline">
                            Manage courses
                        </Link>
                        <Link href="/admin/templates" className="text-sm font-medium text-blue-800 underline-offset-4 hover:underline">
                            Manage templates
                        </Link>
                        <Link href="/admin/papers" className="text-sm font-medium text-blue-800 underline-offset-4 hover:underline">
                            Manage examination papers
                        </Link>
                    </nav>
                </section>
            </div>
        </main>
    );
}
