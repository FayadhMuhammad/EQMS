import { Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { Button } from '@/components/ui/button';

interface Assignment {
    id: number;
    courseCode: string | null;
    courseTitle: string | null;
    examType: string;
    dueAt: string | null;
    status: string;
    isOverdue: boolean;
    paperId: number | null;
    instructions: string;
}

interface PageProps {
    [key: string]: unknown;
    auth: { user: { name: string } | null };
    summary: {
        activeAssignments: number;
        submitted: number;
        completed: number;
        questions: number;
        papers: number;
    };
    assignments: Assignment[];
    flash: { success?: string | null; error?: string | null };
}

type AssignmentFilter = 'all' | 'active' | 'submitted' | 'completed';
const activeStatuses = ['assigned', 'in_progress', 'revision_requested'];
const ASSIGNMENTS_PER_PAGE = 5;

const workspaceStats = [
    { key: 'activeAssignments', label: 'Active assignments' },
    { key: 'submitted', label: 'Awaiting review' },
    { key: 'completed', label: 'Completed' },
    { key: 'questions', label: 'Questions' },
    { key: 'papers', label: 'Exam papers' },
] as const;

export default function Dashboard() {
    const { auth, summary, assignments, flash } = usePage<PageProps>().props;
    const [assignmentFilter, setAssignmentFilter] = useState<AssignmentFilter>('all');
    const [assignmentPage, setAssignmentPage] = useState(0);
    const filterCounts: Record<AssignmentFilter, number> = {
        all: assignments.length,
        active: assignments.filter((assignment) => activeStatuses.includes(assignment.status)).length,
        submitted: assignments.filter((assignment) => assignment.status === 'submitted').length,
        completed: assignments.filter((assignment) => assignment.status === 'completed').length,
    };
    const filteredAssignments = assignments.filter((assignment) => {
        if (assignmentFilter === 'active') return activeStatuses.includes(assignment.status);
        if (assignmentFilter === 'submitted') return assignment.status === 'submitted';
        if (assignmentFilter === 'completed') return assignment.status === 'completed';
        return true;
    });
    const assignmentPageCount = Math.ceil(filteredAssignments.length / ASSIGNMENTS_PER_PAGE);
    const currentAssignmentPage = Math.min(assignmentPage, Math.max(assignmentPageCount - 1, 0));
    const firstVisibleAssignment = currentAssignmentPage * ASSIGNMENTS_PER_PAGE;
    const visibleAssignments = filteredAssignments.slice(
        firstVisibleAssignment,
        firstVisibleAssignment + ASSIGNMENTS_PER_PAGE,
    );

    return (
        <main className="workspace-page min-h-dvh flex-1 bg-background text-ink">
            <LecturerNavigation />
            <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-9 lg:px-8">
                <header className="eqms-lecturer-dashboard-hero eqms-sidebar-surface relative isolate overflow-hidden rounded-[1.75rem] p-6 shadow-[var(--surface-shadow)] sm:p-8 lg:p-10">
                    <div className="relative">
                        <div className="max-w-2xl">
                            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                                Welcome back, {auth.user?.name ?? 'Lecturer'}
                            </h1>
                            <p className="mt-3 max-w-xl text-sm leading-6 text-white/75 sm:text-base">
                                Here’s your current workload and upcoming deadlines.
                            </p>
                        </div>
                    </div>
                </header>

                {flash?.success && <div className="mt-5 rounded-lg border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">{flash.success}</div>}
                {flash?.error && <div className="mt-5 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{flash.error}</div>}

                <section aria-label="Workspace statistics" className="mt-5 overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--surface-shadow)]">
                    <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 sm:gap-5 sm:p-5 lg:grid-cols-5">
                        {workspaceStats.map((stat, index) => (
                            <div
                                key={stat.key}
                                className={`min-w-0 pl-3 ${index === 0 ? '' : 'border-l-2 border-border'}`}
                            >
                                <p className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{summary[stat.key]}</p>
                                <p className="mt-1 text-xs font-medium uppercase tracking-wide text-muted-text">{stat.label}</p>
                            </div>
                        ))}
                    </div>
                </section>

                <section id="assignments" aria-labelledby="assignments-heading" className="mt-8 scroll-mt-6">
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <h2 id="assignments-heading" className="mt-1 text-2xl font-semibold tracking-tight text-ink">Assigned Work</h2>
                        </div>
                        {assignments.length > 0 && (
                            <p className="text-sm text-muted-text">
                                {assignments.length} {assignments.length === 1 ? 'task' : 'tasks'} total
                            </p>
                        )}
                    </div>

                    <div className="rounded-2xl border border-border bg-surface p-4 shadow-[var(--surface-shadow)] sm:p-6">
                        {assignments.length > 0 ? (
                            <>
                                <div className="flex flex-wrap gap-2" aria-label="Filter assignments">
                                    {([
                                        ['all', 'All'],
                                        ['active', 'Needs action'],
                                        ['submitted', 'In review'],
                                        ['completed', 'Completed'],
                                    ] as const).map(([filter, label]) => (
                                        <button
                                            key={filter}
                                            type="button"
                                            aria-pressed={assignmentFilter === filter}
                                            onClick={() => {
                                                setAssignmentFilter(filter);
                                                setAssignmentPage(0);
                                            }}
                                            className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                                                assignmentFilter === filter
                                                    ? 'border-primary bg-primary text-primary-foreground'
                                                    : 'border-border bg-background text-muted-text hover:border-primary/50 hover:text-primary'
                                            }`}
                                        >
                                            {label}<span className="ml-1.5 opacity-75">{filterCounts[filter]}</span>
                                        </button>
                                    ))}
                                </div>

                                {filteredAssignments.length > 0 ? (
                                    <div className="mt-4 grid gap-3">
                                        {visibleAssignments.map((assignment) => (
                                            <article
                                                key={assignment.id}
                                                className="overflow-hidden rounded-2xl border border-border bg-background p-4 shadow-sm sm:p-5"
                                            >
                                                <div className="flex flex-wrap items-start justify-between gap-4">
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="inline-flex rounded-md bg-primary-tint px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
                                                                {assignment.courseCode ?? 'Course'}
                                                            </span>
                                                            {assignment.status === 'completed' && (
                                                                <span className="inline-flex rounded-full border border-success/30 bg-success-bg px-2.5 py-1 text-xs font-semibold text-success">
                                                                    Completed
                                                                </span>
                                                            )}
                                                        </div>
                                                        <h3 className="mt-3 text-lg font-semibold leading-snug text-ink">{assignment.examType}</h3>
                                                        {assignment.courseTitle && (
                                                            <p className="mt-1 text-sm text-muted-text">{assignment.courseTitle}</p>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                                                    <p className={`inline-flex items-center gap-2 text-sm ${assignment.isOverdue ? 'font-semibold text-danger' : 'text-muted-text'}`}>
                                                        {assignment.isOverdue ? (
                                                            <span className="rounded-full border border-danger/30 bg-danger-bg px-2 py-0.5 text-xs font-semibold text-danger">
                                                                Overdue
                                                            </span>
                                                        ) : (
                                                            <span aria-hidden="true" className="text-primary">◷</span>
                                                        )}
                                                        {assignment.dueAt ? `Due ${assignment.dueAt}` : 'No due date'}
                                                    </p>
                                                    {assignment.paperId ? (
                                                        <Link href={`/lecturer/exam-papers/${assignment.paperId}/edit`} className="text-sm font-semibold text-primary hover:underline">
                                                            {assignment.status === 'revision_requested' ? 'Revise paper →' : 'Open paper →'}
                                                        </Link>
                                                    ) : (
                                                        <Button type="button" size="sm" onClick={() => router.post(`/lecturer/assignments/${assignment.id}/start`)}>
                                                            {assignment.status === 'in_progress' ? 'Continue' : 'Start'}
                                                        </Button>
                                                    )}
                                                </div>
                                                {assignment.instructions?.trim() && (
                                                    <details className="mt-4 overflow-hidden rounded-xl border border-border bg-surface">
                                                        <summary
                                                            className="flex cursor-pointer list-none items-center justify-between gap-4 bg-surface px-4 py-3 hover:bg-surface active:bg-surface focus:bg-surface focus-visible:bg-surface focus-visible:outline-none focus-visible:ring-0 [&::-webkit-details-marker]:hidden"
                                                            style={{ WebkitTapHighlightColor: 'transparent' }}
                                                        >
                                                            <span className="min-w-0">
                                                                <span className="block text-sm font-semibold text-ink">Instructions</span>
                                                            </span>
                                                            <svg
                                                                aria-hidden="true"
                                                                viewBox="0 0 20 20"
                                                                fill="none"
                                                                className="size-4 shrink-0 text-muted-text"
                                                            >
                                                                <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                                                            </svg>
                                                        </summary>
                                                        <div className="border-t border-border bg-background/70 px-4 py-3 sm:px-5">
                                                            <p className="whitespace-pre-wrap break-words text-sm leading-6 text-ink">
                                                                {assignment.instructions}
                                                            </p>
                                                        </div>
                                                    </details>
                                                )}
                                            </article>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="mt-4 rounded-xl bg-background p-5 text-sm text-muted-text">No assignments match this filter. Try another status.</p>
                                )}
                                {filteredAssignments.length > ASSIGNMENTS_PER_PAGE && (
                                    <nav
                                        className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"
                                        aria-label="Assigned work pages"
                                    >
                                        <p className="text-sm text-muted-text">
                                            Showing {firstVisibleAssignment + 1}–{Math.min(
                                                firstVisibleAssignment + ASSIGNMENTS_PER_PAGE,
                                                filteredAssignments.length,
                                            )} of {filteredAssignments.length} assignments
                                        </p>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                aria-label="Previous assignment page"
                                                disabled={currentAssignmentPage === 0}
                                                onClick={() => setAssignmentPage((page) => Math.max(page - 1, 0))}
                                                className="rounded-lg border border-border bg-background px-3 py-2 text-sm font-semibold text-ink transition-colors hover:border-primary/40 hover:bg-primary-tint/40 disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                Previous
                                            </button>
                                            <span className="min-w-20 text-center text-xs font-medium text-muted-text" aria-live="polite">
                                                Page {currentAssignmentPage + 1} of {assignmentPageCount}
                                            </span>
                                            <button
                                                type="button"
                                                aria-label="Next assignment page"
                                                disabled={currentAssignmentPage >= assignmentPageCount - 1}
                                                onClick={() => setAssignmentPage((page) => Math.min(page + 1, assignmentPageCount - 1))}
                                                className="rounded-lg border border-border bg-background px-3 py-2 text-sm font-semibold text-ink transition-colors hover:border-primary/40 hover:bg-primary-tint/40 disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                Next
                                            </button>
                                        </div>
                                    </nav>
                                )}
                            </>
                        ) : (
                            <div className="rounded-2xl border border-dashed border-border bg-background px-6 py-12 text-center">
                                <div aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-tint text-2xl text-primary">
                                    ✓
                                </div>
                                <h3 className="mt-4 text-lg font-semibold text-ink">No assigned work yet</h3>
                                <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted-text">
                                    No assignments yet. When a Moderator sends you exam work, you’ll find its instructions and deadline here.
                                </p>
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </main>
    );
}
