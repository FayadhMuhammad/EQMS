import { Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { useConfirmation } from '@/components/ConfirmationDialog';
import { Button as SharedButton, type ButtonProps } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { formatMarks } from '@/lib/formatMarks';
import { paperStatusBadgeClass } from '@/lib/paperStatusBadge';
import { cn } from '@/lib/utils';
import { laravelProxyUrl } from '@next/lib/laravel-url';

function Button(props: ButtonProps) {
    return <SharedButton {...props} className={cn(props.className, 'hover:translate-y-0 active:translate-y-0')} />;
}

const PAPERS_PER_PAGE = 10;

interface PaperRow {
    id: number;
    title: string;
    status: string;
    date: string | null;
    courseCode: string | null;
    semesterName: string;
    session: string;
    generatedSemesterName: string;
    generatedSession: string;
    totalMarks: number;
    updatedAt: string | null;
    downloadUrl: string | null;
    reviewStatus: string | null;
    hasReviewNotes: boolean;
    canSubmitForReview: boolean;
}

interface PageProps {
    [key: string]: unknown;
    papers: PaperRow[];
    errors: { paper?: string };
    flash: { success?: string | null; error?: string | null };
}

export default function Index() {
    const { papers, errors, flash } = usePage<PageProps>().props;
    const { confirm, dialog } = useConfirmation();
    const [visiblePapers, setVisiblePapers] = useState(papers);
    const [selectedSemester, setSelectedSemester] = useState('');
    const [currentPage, setCurrentPage] = useState(0);
    const generatedSemesters = Array.from(new Map(
        visiblePapers
            .filter((paper) => paper.downloadUrl && paper.generatedSemesterName)
            .map((paper) => {
                const key = `${paper.generatedSemesterName}|${paper.generatedSession}`;
                return [key, {
                    key,
                    semesterName: paper.generatedSemesterName,
                    session: paper.generatedSession,
                }] as const;
            }),
    ).values()).sort((left, right) => right.session.localeCompare(left.session) || left.semesterName.localeCompare(right.semesterName));
    const filteredPapers = selectedSemester
        ? visiblePapers.filter((paper) => paper.downloadUrl
            && `${paper.generatedSemesterName}|${paper.generatedSession}` === selectedSemester)
        : visiblePapers;
    const pageCount = Math.max(1, Math.ceil(filteredPapers.length / PAPERS_PER_PAGE));
    const page = Math.min(currentPage, pageCount - 1);
    const paginatedPapers = filteredPapers.slice(page * PAPERS_PER_PAGE, (page + 1) * PAPERS_PER_PAGE);

    const removePaper = async (paper: PaperRow) => {
        const confirmed = await confirm({
            title: 'Delete examination paper?',
            message: `Delete "${paper.title}"? This cannot be undone.`,
            confirmLabel: 'Delete paper',
            destructive: true,
        });
        if (!confirmed) return;
        router.delete(`/lecturer/exam-papers/${paper.id}`, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => setVisiblePapers((current) => current.filter(({ id }) => id !== paper.id)),
        });
    };

    return (
        <main className="workspace-page no-card-lift min-h-dvh flex-1 bg-background text-ink">
            <LecturerNavigation />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight text-navy sm:text-4xl">Exam Papers</h1>
                        <p className="mt-2 text-sm leading-6 text-muted-text">Build and manage your examination papers.</p>
                    </div>
                    <Button asChild>
                        <Link href="/lecturer/exam-papers/create">
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-4">
                                <path d="M12 5v14M5 12h14" />
                            </svg>
                            New Paper
                        </Link>
                    </Button>
                </header>

                {flash?.success && <div className="mb-4 rounded-lg border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">{flash.success}</div>}
                {flash?.error && <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{flash.error}</div>}
                {errors.paper && <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{errors.paper}</div>}

                <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--surface-shadow)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                        <h2 className="text-base font-semibold text-ink">Your examination papers</h2>
                        <div className="w-full sm:w-64">
                            <label className="mb-1 block text-sm font-semibold text-ink" htmlFor="generated-semester-filter">Filter by generated semester</label>
                            <SelectField
                                id="generated-semester-filter"
                                className="h-10"
                                value={selectedSemester}
                                onChange={(event) => {
                                    setSelectedSemester(event.target.value);
                                    setCurrentPage(0);
                                }}
                            >
                                <option value="">All papers</option>
                                {generatedSemesters.map((semester) => (
                                    <option key={semester.key} value={semester.key}>
                                        {semester.semesterName}{semester.session ? ` · ${semester.session}` : ''}
                                    </option>
                                ))}
                            </SelectField>
                        </div>
                    </div>
                    {filteredPapers.length ? (
                        <ul className="divide-y divide-border">
                            {paginatedPapers.map((paper) => (
                                <li key={paper.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                                    <div className="min-w-0">
                                        <Link href={`/lecturer/exam-papers/${paper.id}/edit`} className="font-semibold text-navy hover:text-primary">
                                            {paper.title}
                                        </Link>
                                        <p className="mt-1 text-sm text-muted-text">
                                            {paper.courseCode ?? 'Course unavailable'} · {paper.date ?? 'Date not set'} · {formatMarks(paper.totalMarks)} marks
                                        </p>
                                        {(paper.semesterName || paper.session) && (
                                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                                {(paper.generatedSemesterName || paper.semesterName) && (
                                                    <span className="inline-flex items-center rounded-md border border-primary/20 bg-primary-tint px-2.5 py-1 text-sm font-semibold tracking-wide text-primary">
                                                        {paper.generatedSemesterName || paper.semesterName}
                                                    </span>
                                                )}
                                                {(paper.generatedSession || paper.session) && (
                                                    <span className="text-xs font-medium text-muted-text">Session {paper.generatedSession || paper.session}</span>
                                                )}
                                            </div>
                                        )}
                                        {paper.hasReviewNotes && (
                                            <Link
                                                href={`/lecturer/exam-papers/${paper.id}/edit#review-notes`}
                                                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                            >
                                                Review notes <span aria-hidden="true">→</span>
                                            </Link>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {(paper.reviewStatus ?? paper.status).toLowerCase() !== 'generated' && (
                                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${paperStatusBadgeClass(paper.reviewStatus ?? paper.status)}`}>
                                                {paper.reviewStatus?.replace(/_/g, ' ') ?? paper.status.replace(/_/g, ' ')}
                                            </span>
                                        )}
                                        {paper.canSubmitForReview && (
                                            <Button
                                                type="button"
                                                variant="default"
                                                size="sm"
                                                onClick={() => router.post(`/lecturer/exam-papers/${paper.id}/submit-for-review`, {}, { preserveScroll: true })}
                                            >
                                                Submit for review
                                            </Button>
                                        )}
                                        {paper.downloadUrl ? (
                                            <a
                                                href={laravelProxyUrl(paper.downloadUrl)}
                                                aria-label={`Download exam paper ${paper.title}`}
                                                title="Download PDF"
                                                className="inline-flex size-8 items-center justify-center rounded-md text-primary transition-colors hover:bg-primary-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                            >
                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                    <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3" />
                                                </svg>
                                            </a>
                                        ) : (
                                            <span
                                                aria-label={`Download unavailable for ${paper.title}; generate the PDF first`}
                                                title="Generate the PDF first"
                                                className="inline-flex size-8 items-center justify-center rounded-md text-surface/80"
                                            >
                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                    <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3" />
                                                </svg>
                                            </span>
                                        )}
                                        <Button
                                            asChild
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="size-8 rounded-md text-muted-text hover:bg-background hover:text-ink"
                                        >
                                            <Link
                                                href={`/lecturer/exam-papers/${paper.id}/edit`}
                                                aria-label={`Edit exam paper ${paper.title}`}
                                                title="Edit exam paper"
                                            >
                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                    <path d="m15 5 4 4M4 20l4.5-1 10.7-10.7a2.12 2.12 0 0 0-3-3L5.5 16 4 20Z" />
                                                </svg>
                                            </Link>
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="size-8 rounded-md text-danger hover:bg-danger-bg hover:text-danger"
                                            onClick={() => removePaper(paper)}
                                            aria-label={`Delete exam paper ${paper.title}`}
                                            title="Delete exam paper"
                                        >
                                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6" />
                                            </svg>
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="px-5 py-10 text-center text-sm text-muted-text">
                            {selectedSemester
                                ? 'No generated papers for this semester.'
                                : 'No exam papers yet. Create one to get started.'}
                        </p>
                    )}
                    {filteredPapers.length > 0 && (
                        <nav
                            aria-label="Exam paper pages"
                            className="flex items-center justify-between gap-3 border-t border-border bg-background/50 px-5 py-3"
                        >
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={page === 0}
                                onClick={() => setCurrentPage(Math.max(0, page - 1))}
                            >
                                Previous
                            </Button>
                            <span className="text-sm font-medium text-muted-text" aria-live="polite">
                                Page {page + 1} of {pageCount}
                            </span>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={page >= pageCount - 1}
                                onClick={() => setCurrentPage(Math.min(pageCount - 1, page + 1))}
                            >
                                Next
                            </Button>
                        </nav>
                    )}
                </section>
            </div>
            {dialog}
        </main>
    );
}
