import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import { AdminNavigation } from '@/components/admin/Navigation';
import { useConfirmation } from '@/components/ConfirmationDialog';
import { PdfReviewViewer } from '@next/components/PdfReviewViewer';
import { laravelProxyUrl } from '@next/lib/laravel-url';
import { Button } from '@/components/ui/button';

interface DashboardProps {
    [key: string]: unknown;
    pendingModerators: { id: number; name: string; email: string; registeredAt: string | null }[];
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
            updatedAt: string | null;
            editor: string | null;
            isCurrent: boolean;
            previewUrl: string | null;
        }[];
    } | null;
    flash: { error?: string | null; success?: string | null; warning?: string | null };
}

const GENERATED_PAPERS_CHART_MAX = 10;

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
    const { summary, analytics, template, pendingModerators, flash } = usePage<DashboardProps>().props;
    const [preview, setPreview] = useState<{ templateName: string; versionNumber: number | null; url: string } | null>(null);
    const [processingModeratorId, setProcessingModeratorId] = useState<number | null>(null);
    const [moderatorRequestIndex, setModeratorRequestIndex] = useState(0);
    const { confirm, dialog } = useConfirmation();
    const selectedModeratorIndex = Math.min(moderatorRequestIndex, Math.max(pendingModerators.length - 1, 0));
    const selectedModerator = pendingModerators[selectedModeratorIndex];

    const updateModeratorRequest = (moderatorId: number, decision: 'activate' | 'reject') => {
        router.post(`/admin/moderators/${moderatorId}/${decision}`, {}, {
            preserveScroll: true,
            onStart: () => setProcessingModeratorId(moderatorId),
            onFinish: () => setProcessingModeratorId(null),
        });
    };

    const rejectModerator = async (moderator: DashboardProps['pendingModerators'][number]) => {
        const confirmed = await confirm({
            title: `Reject ${moderator.name}'s moderator request?`,
            message: `${moderator.email} will receive an email notification. This request cannot be approved after rejection.`,
            confirmLabel: 'Reject request',
            destructive: true,
        });

        if (confirmed) updateModeratorRequest(moderator.id, 'reject');
    };

    useEffect(() => {
        if (!preview) return;
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setPreview(null);
        };
        window.addEventListener('keydown', closeOnEscape);
        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [preview]);

    const showPreview = (templateName: string, versionNumber: number | null, url: string | null) => {
        if (!url) return;
        setPreview({ templateName, versionNumber, url: laravelProxyUrl(url) });
    };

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
    const courseMax = Math.max(...analytics.questionsByCourse.map((item) => item.value), 1);
    const paperStatusTotal = analytics.paperStatuses.reduce((total, item) => total + item.value, 0);
    const knownPaperStatusColors: Record<string, string> = {
        generated: '#60a5fa',
        approved: '#34d399',
        revision_requested: '#fbbf24',
        rejected: '#f87171',
        pending: '#a78bfa',
        pending_review: '#fb923c',
        draft: '#94a3b8',
    };
    const paperStatusColors: Record<string, string> = {};
    const usedPaperStatusColors = new Set(Object.values(knownPaperStatusColors));
    let fallbackColorIndex = 0;
    analytics.paperStatuses.forEach((item) => {
        const key = item.label.toLowerCase().replace(/\s+/g, '_');
        const knownColor = knownPaperStatusColors[key];
        if (knownColor) {
            paperStatusColors[key] = knownColor;
            return;
        }

        let fallbackColor = '';
        do {
            const hue = (fallbackColorIndex * 137.508) % 360;
            fallbackColor = `hsl(${hue} 68% 62%)`;
            fallbackColorIndex += 1;
        } while (usedPaperStatusColors.has(fallbackColor));

        paperStatusColors[key] = fallbackColor;
        usedPaperStatusColors.add(fallbackColor);
    });
    const chartCircumference = 2 * Math.PI * 42;
    let chartOffset = 0;
    const paperStatusSegments = paperStatusTotal > 0
        ? analytics.paperStatuses.map((item) => {
            const segmentLength = (item.value / paperStatusTotal) * chartCircumference;
            const dashOffset = chartOffset;
            chartOffset += segmentLength;

            const color = paperStatusColors[item.label.toLowerCase().replace(/\s+/g, '_')];

            return {
                item,
                dashArray: `${segmentLength} ${chartCircumference - segmentLength}`,
                dashOffset: -dashOffset,
                stroke: color,
            };
        })
        : [];

    return (
        <main className="workspace-page admin-dashboard-neumorphic min-h-full flex-1 bg-background text-ink">
            <AdminNavigation />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <header className="mb-6">
                    <h1 className="text-3xl font-semibold tracking-tight text-navy sm:text-4xl">Dashboard</h1>
                    <p className="mt-2 text-sm leading-6 text-muted-text">
                        Live overview of the question bank and lecturer papers generated with system templates.
                    </p>
                </header>

                {flash?.success && (
                    <div className="mb-4 rounded-lg border border-success bg-success-bg px-4 py-3 text-sm text-success" role="status">
                        {flash.success}
                    </div>
                )}
                {flash?.warning && (
                    <div className="mb-4 rounded-lg border border-warning bg-warning-bg px-4 py-3 text-sm text-warning" role="status">
                        {flash.warning}
                    </div>
                )}
                {flash?.error && (
                    <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">
                        {flash.error}
                    </div>
                )}

                <section aria-label="EQMS summary" className="admin-dashboard-summary-grid">
                    {cards.map((card) => (
                        <article key={card.label} className="admin-dashboard-card min-w-0 rounded-2xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)]">
                            <h2 className="text-xs font-medium text-warning" style={{ color: 'var(--warning)' }}>{card.label}</h2>
                            <p className="mt-2 text-4xl font-semibold tracking-tight text-ink">{card.value}</p>
                            <p className="mt-1 text-xs text-muted-text">{card.detail}</p>
                        </article>
                    ))}
                </section>

                <section aria-labelledby="moderator-approvals-title" className="admin-dashboard-card mt-5 rounded-2xl border border-border bg-warning-bg/80 p-5 shadow-[var(--surface-shadow)] sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-warning">Access requests</p>
                            <h2 id="moderator-approvals-title" className="mt-1 text-lg font-semibold text-ink">Moderator accounts awaiting approval</h2>
                        </div>
                        <span className="rounded-full bg-warning-bg px-3 py-1 text-sm font-bold text-warning">{pendingModerators.length} pending</span>
                    </div>
                    {selectedModerator ? (
                        <div className="admin-dashboard-card mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4">
                            <div className="flex min-w-0 items-center gap-3">
                                {pendingModerators.length > 1 && (
                                    <nav aria-label="Moderator access requests" className="flex shrink-0 items-center gap-1">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="size-8 rounded-md text-muted-text hover:text-ink"
                                            aria-label="Previous moderator request"
                                            title="Previous moderator request"
                                            disabled={selectedModeratorIndex === 0 || processingModeratorId !== null}
                                            onClick={() => setModeratorRequestIndex(selectedModeratorIndex - 1)}
                                        >
                                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                <path d="m15 18-6-6 6-6" />
                                            </svg>
                                        </Button>
                                        <span className="min-w-10 text-center text-xs font-semibold text-muted-text" aria-live="polite">
                                            {selectedModeratorIndex + 1} / {pendingModerators.length}
                                        </span>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="size-8 rounded-md text-muted-text hover:text-ink"
                                            aria-label="Next moderator request"
                                            title="Next moderator request"
                                            disabled={selectedModeratorIndex >= pendingModerators.length - 1 || processingModeratorId !== null}
                                            onClick={() => setModeratorRequestIndex(selectedModeratorIndex + 1)}
                                        >
                                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                <path d="m9 18 6-6-6-6" />
                                            </svg>
                                        </Button>
                                    </nav>
                                )}
                                <div className="min-w-0">
                                    <p className="truncate font-semibold text-ink">{selectedModerator.name}</p>
                                    <p className="truncate text-sm text-muted-text">{selectedModerator.email}</p>
                                </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="border-danger text-danger hover:bg-danger-bg hover:text-danger"
                                    disabled={processingModeratorId !== null}
                                    onClick={() => rejectModerator(selectedModerator)}
                                >
                                    {processingModeratorId === selectedModerator.id ? 'Rejecting…' : 'Reject'}
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    className="bg-primary text-surface hover:bg-primary-hover"
                                    disabled={processingModeratorId !== null}
                                    aria-busy={processingModeratorId === selectedModerator.id}
                                    onClick={() => updateModeratorRequest(selectedModerator.id, 'activate')}
                                >
                                    {processingModeratorId === selectedModerator.id ? (
                                        <span className="inline-flex items-center gap-2" role="status" aria-live="polite">
                                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-4 animate-spin">
                                                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
                                                <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                                            </svg>
                                            Approving...
                                        </span>
                                    ) : 'Approve'}
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <p className="mt-3 text-sm text-muted-text">There are no moderator accounts waiting for approval.</p>
                    )}
                </section>

                <section aria-label="Dashboard analytics" className="mt-5 grid gap-5 lg:grid-cols-[1.45fr_0.85fr]">
                    <article className="admin-dashboard-card rounded-2xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)] sm:p-6">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Activity</p>
                                <h2 className="mt-1 text-lg font-semibold text-ink">Generated papers</h2>
                            </div>
                            <span className="rounded-full bg-background px-3 py-1 text-xs font-medium text-muted-text">Last 7 days</span>
                        </div>
                        <div className="mt-6 flex h-48 items-end gap-2 sm:gap-4">
                            {analytics.generatedTrend.map((item) => (
                                <div key={item.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                                    <span className="text-xs font-semibold text-ink">{item.value}</span>
                                    <div className="admin-dashboard-chart-track flex h-36 w-full items-end rounded-lg px-1.5 pt-1">
                                        <div
                                            className="admin-dashboard-chart-bar w-full rounded-t-md rounded-b-none bg-primary transition-[height] duration-500"
                                            style={{
                                                height: `${Math.min(Math.max(item.value, 0) / GENERATED_PAPERS_CHART_MAX, 1) * 100}%`,
                                                minHeight: 0,
                                            }}
                                            title={`${item.value} paper${item.value === 1 ? '' : 's'} on ${item.date}`}
                                        />
                                    </div>
                                    <span className="text-[11px] font-medium text-muted-text">{item.label}</span>
                                </div>
                            ))}
                        </div>
                    </article>

                    <article className="admin-dashboard-card dashboard-paper-status-card eqms-sidebar-surface rounded-2xl border border-border p-5 shadow-[var(--surface-shadow)] sm:p-6">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-surface/80">Generated</p>
                                <h2 className="mt-1 text-lg font-semibold">Paper status</h2>
                            </div>
                            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/80">
                                {summary.papersGenerated} total
                            </span>
                        </div>
                        <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:justify-center sm:gap-8">
                            {paperStatusTotal > 0 ? (
                                <>
                                    <div className="relative h-36 w-36 shrink-0" role="img" aria-label={`Paper status distribution: ${paperStatusTotal} papers`}>
                                        <svg viewBox="0 0 100 100" className="admin-dashboard-pie-chart h-full w-full -rotate-90" aria-hidden="true">
                                            <circle cx="50" cy="50" r="42" fill="none" stroke="rgb(0 0 0 / 0.2)" strokeWidth="12" />
                                            {paperStatusSegments.map(({ item, dashArray, dashOffset }) => (
                                                <circle
                                                    key={`${item.label}-shadow`}
                                                    cx="50"
                                                    cy="51"
                                                    r="42"
                                                    fill="none"
                                                    stroke="rgb(0 0 0 / 0.28)"
                                                    strokeWidth="12"
                                                    strokeDasharray={dashArray}
                                                    strokeDashoffset={dashOffset}
                                                />
                                            ))}
                                            {paperStatusSegments.map(({ item, dashArray, dashOffset, stroke }) => (
                                                <circle
                                                    key={item.label}
                                                    cx="50"
                                                    cy="50"
                                                    r="42"
                                                    fill="none"
                                                    stroke={stroke}
                                                    strokeWidth="12"
                                                    strokeDasharray={dashArray}
                                                    strokeDashoffset={dashOffset}
                                                />
                                            ))}
                                            <circle cx="50" cy="50" r="47.5" fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth="0.75" />
                                            <circle cx="50" cy="50" r="36.5" fill="none" stroke="rgb(0 0 0 / 0.28)" strokeWidth="1" />
                                        </svg>
                                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                                            <span className="text-3xl font-semibold leading-none text-surface">{paperStatusTotal}</span>
                                            <span className="mt-1 text-[11px] text-white/70">papers</span>
                                        </div>
                                    </div>
                                    <ul className="w-full space-y-2 sm:max-w-52" aria-label="Paper status legend">
                                        {analytics.paperStatuses.map((item) => (
                                            <li key={item.label} className="flex items-center justify-between gap-3 text-sm">
                                                <span className="flex min-w-0 items-center gap-2 text-white/80">
                                                    <span
                                                        aria-hidden="true"
                                                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                                                        style={{ backgroundColor: paperStatusColors[item.label.toLowerCase().replace(/\s+/g, '_')] }}
                                                    />
                                                    <span className="truncate">
                                                        {item.label === 'Generated' ? 'Awaiting submission' : item.label}
                                                    </span>
                                                </span>
                                                <span className="shrink-0 font-semibold text-surface">{item.value}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </>
                            ) : <p className="py-8 text-sm text-white/70">No examination papers yet.</p>}
                        </div>
                        <dl className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 border-t border-surface/10 pt-4">
                            <div className="min-w-0">
                                <dt className="text-[11px] font-medium uppercase tracking-wide text-surface">Template</dt>
                                <dd className="mt-1 truncate text-sm font-medium text-surface" title={template?.name ?? 'Not configured'}>
                                    {template?.name ?? 'Not configured'}
                                </dd>
                                {template?.version !== null && template?.version !== undefined && (
                                    <dd className="mt-0.5 text-xs text-surface">Version {template.version}</dd>
                                )}
                            </div>
                            <div className="text-right">
                                <dt className="text-[11px] font-medium uppercase tracking-wide text-surface">Courses</dt>
                                <dd className="mt-1 text-sm font-semibold text-surface">{summary.courses}</dd>
                            </div>
                            <div className="text-right">
                                <dt className="text-[11px] font-medium uppercase tracking-wide text-surface">Questions</dt>
                                <dd className="mt-1 text-sm font-semibold text-surface">{summary.questions}</dd>
                            </div>
                        </dl>
                    </article>
                </section>

                <section aria-labelledby="course-activity-heading" className="admin-dashboard-card mt-5 rounded-2xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)] sm:p-6">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Question bank</p>
                            <h2 id="course-activity-heading" className="mt-1 text-lg font-semibold text-ink">Questions by course</h2>
                        </div>
                        <Link href="/admin/courses" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">View courses</Link>
                    </div>
                    {analytics.questionsByCourse.length > 0 ? (
                        <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                            {analytics.questionsByCourse.map((item) => (
                                <div key={item.label}>
                                    <div className="mb-2 flex items-center justify-between text-xs">
                                        <span className="font-semibold text-ink">{item.label}</span>
                                        <span className="text-muted-text">{item.value} questions</span>
                                    </div>
                                    <div className="admin-dashboard-chart-track h-3 rounded-full">
                                        <div className="admin-dashboard-chart-bar h-3 rounded-full bg-primary" style={{ width: `${Math.max((item.value / courseMax) * 100, 4)}%` }} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : <p className="mt-5 text-sm text-muted-text">No accessible questions are available yet.</p>}
                </section>

                <section aria-labelledby="default-template-heading" className="admin-dashboard-card mt-5 overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--surface-shadow)]">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-background/70 px-5 py-4 sm:px-6">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 id="default-template-heading" className="text-lg font-semibold text-ink">Paper Format</h2>
                            </div>
                            <p className="mt-1 text-sm text-muted-text">The format currently used for new examination papers.</p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                            {template?.previewUrl ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => showPreview(template.name, template.version, template.previewUrl)}
                                >
                                    Preview
                                </Button>
                            ) : (
                                <Button type="button" variant="outline" size="sm" disabled title="No saved template version is available to preview yet.">
                                    Preview
                                </Button>
                            )}
                            <Button asChild type="button" size="sm">
                                <Link href={template ? `/admin/templates/${template.id}/edit` : '/admin/templates'}>Edit Template</Link>
                            </Button>
                        </div>
                    </div>

                    <div className="p-5 sm:p-6">
                        {template ? (
                            <>
                                <div className="admin-dashboard-card flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/15 bg-primary-tint/40 p-4 sm:px-5">
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold uppercase tracking-wide text-primary">Current default</p>
                                        <h3 className="mt-1 break-words text-base font-semibold text-navy">
                                            {template.name}
                                            {template.version !== null && <span className="ml-2 text-sm font-medium text-muted-text">Version {template.version}</span>}
                                        </h3>
                                        <p className="mt-1 text-xs text-muted-text">
                                            Updated {template.updatedAt ? formatDate(template.updatedAt) : 'date unavailable'}
                                            {template.editor ? ` by ${template.editor}` : ''}
                                        </p>
                                    </div>
                                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-primary shadow-sm" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                                            <path d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z" />
                                            <path d="M14 3.75v4h4M8.5 12h7M8.5 15.5h7" />
                                        </svg>
                                    </span>
                                </div>

                                {template.settings.length > 0 ? (
                                    <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                        {template.settings.map((setting) => (
                                            <div key={setting.label} className="admin-dashboard-card min-w-0 rounded-lg border border-border bg-surface px-3.5 py-3">
                                                <dt className="text-xs font-medium text-muted-text">{setting.label}</dt>
                                                <dd className="mt-1.5 break-words text-sm font-medium text-ink">{setting.value || 'Not set'}</dd>
                                            </div>
                                        ))}
                                    </dl>
                                ) : (
                                    <p className="mt-4 rounded-lg border border-dashed border-border px-4 py-5 text-sm text-muted-text">
                                        No formatting settings are stored for this template.
                                    </p>
                                )}

                                <div className="mt-5 border-t border-border pt-5">
                                    <div className="flex items-center justify-between gap-3">
                                        <h3 className="text-sm font-semibold text-ink">Version history</h3>
                                    </div>
                                    {template.versions.length > 0 ? (
                                        <ol className="mt-3 grid gap-2 sm:grid-cols-2">
                                            {template.versions.slice(0, 4).map((version) => (
                                                <li key={version.id} className="admin-dashboard-card flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border bg-background/60 px-3.5 py-3">
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <p className="text-sm font-semibold text-ink">Version {version.number}</p>
                                                            {version.isCurrent && (
                                                                <span className="rounded-full bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success">Active</span>
                                                            )}
                                                        </div>
                                                        <p className="mt-1 truncate text-xs text-muted-text">
                                                            {formatDate(version.updatedAt)}
                                                            {version.editor ? `, ${version.editor}` : ''}
                                                        </p>
                                                    </div>
                                                    {version.previewUrl ? (
                                                        <button
                                                            type="button"
                                                            aria-label={`Preview version ${version.number} of ${template.name}`}
                                                            onClick={() => showPreview(template.name, version.number, version.previewUrl)}
                                                            className="shrink-0 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                                        >
                                                            Preview
                                                        </button>
                                                    ) : (
                                                        <span className="shrink-0 text-xs text-muted-text">Preview unavailable</span>
                                                    )}
                                                </li>
                                            ))}
                                        </ol>
                                    ) : (
                                        <p className="mt-2 text-sm text-muted-text">No template versions are available.</p>
                                    )}
                                </div>
                                <p className="mt-4 text-xs leading-5 text-muted-text">
                                    Editing a template creates a new version. Previously generated lecturer papers keep their recorded template version.
                                </p>
                            </>
                        ) : (
                            <div className="admin-dashboard-card rounded-lg border border-dashed border-border bg-background px-4 py-6 text-center">
                                <p className="text-sm font-medium text-ink">No default examination template is configured.</p>
                                <p className="mt-1 text-sm text-muted-text">
                                    Create a template definition to configure examination paper versions.
                                </p>
                            </div>
                        )}
                    </div>
                </section>
            </div>
            {preview && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-3 sm:p-6"
                    role="presentation"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setPreview(null);
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="dashboard-template-preview-title"
                        className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-2xl"
                    >
                        <header className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 sm:px-6">
                            <h2 id="dashboard-template-preview-title" className="min-w-0 truncate font-semibold text-ink">
                                PDF preview · {preview.templateName}
                                {preview.versionNumber !== null ? ` · Version ${preview.versionNumber}` : ''}
                            </h2>
                            <Button type="button" variant="outline" size="sm" autoFocus onClick={() => setPreview(null)}>
                                Close
                            </Button>
                        </header>
                        <div className="min-h-0 flex-1 overflow-hidden p-3 sm:p-5">
                            <PdfReviewViewer
                                url={preview.url}
                                annotations={[]}
                                onTextSelected={() => undefined}
                                onRemoveAnnotation={() => undefined}
                                onUndo={() => undefined}
                                mode="preview"
                            />
                        </div>
                    </section>
                </div>
            )}
            {dialog}
        </main>
    );
}
