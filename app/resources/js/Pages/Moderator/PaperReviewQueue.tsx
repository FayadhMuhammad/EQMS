import { router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import { useLocale } from '@/components/LocaleContext';
import { WorkspaceNavigation } from '@/components/WorkspaceNavigation';
import { Button } from '@/components/ui/button';
import { PdfReviewViewer } from '@next/components/PdfReviewViewer';
import type { PdfReviewAnnotation } from '@next/components/PdfReviewViewer';

interface PaperReviewCase {
    id: number;
    status: string;
    submittedAt: string | null;
    paper: {
        title: string;
        revisionNumber: number;
        courseCode: string;
        courseName: string;
        lecturer: string;
        pdfUrl: string;
    };
}

interface PaperReviewProps {
    [key: string]: unknown;
    auth: { user: { name: string } | null };
    reviewCases: PaperReviewCase[];
    errors: { [key: string]: string | undefined };
    flash: { success?: string | null; error?: string | null };
}

type PaperDecision = 'approved' | 'revision_requested' | 'rejected';

export default function PaperReviewQueue() {
    const { auth, reviewCases, errors, flash } = usePage<PaperReviewProps>().props;
    const { t } = useLocale();
    const [activeCaseId, setActiveCaseId] = useState<number | null>(null);
    const activeCase = reviewCases.find((reviewCase) => reviewCase.id === activeCaseId);

    const decide = (reviewCase: PaperReviewCase, decision: PaperDecision, feedback: string, annotations: PdfReviewAnnotation[]) => {
        router.post(`/moderator/review-cases/${reviewCase.id}`, {
            decision,
            feedback,
            annotations,
        }, { preserveScroll: true });
    };

    return (
        <main className="workspace-page min-h-dvh flex-1 bg-background text-ink">
            <WorkspaceNavigation
                workspaceLabel={t('Moderator workspace')}
                roleLabel={t('Moderator')}
                userName={auth.user?.name ?? t('Moderator')}
                links={[
                    { label: t('Assign Task'), href: '/moderator/assignments', active: false, icon: 'review' },
                    { label: t('Question review'), href: '/moderator/dashboard', active: false, icon: 'questions' },
                    { label: t('Paper review'), href: '/moderator/paper-reviews', active: true, icon: 'papers' },
                ]}
            />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <header className="mb-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{t('Examination moderation')}</p>
                    <h1 className="mt-1 text-3xl font-semibold tracking-tight text-navy sm:text-4xl">{t('Paper review')}</h1>
                    <p className="mt-2 text-sm leading-6 text-muted-text">{t('Open a submitted paper to review its PDF, add comments, and record your decision.')}</p>
                </header>

                {flash?.success && <div className="mb-4 rounded-lg border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">{flash.success}</div>}
                {flash?.error && <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{flash.error}</div>}
                {errors.feedback && <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{errors.feedback}</div>}

                {activeCase ? (
                    <section>
                        <button
                            type="button"
                            onClick={() => setActiveCaseId(null)}
                            className="mb-3 text-sm font-semibold text-primary hover:underline"
                        >
                            ← {t('All papers')}
                        </button>
                        <PaperReviewWorkspace
                            key={activeCase.id}
                            reviewCase={activeCase}
                            onDecision={decide}
                        />
                    </section>
                ) : reviewCases.length ? (
                    <section aria-label={t('Papers waiting for review')} className="space-y-3">
                        {reviewCases.map((reviewCase) => (
                            <article key={reviewCase.id} className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)] sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="font-semibold text-ink">{reviewCase.paper.courseCode} · {reviewCase.paper.courseName}</h2>
                                        <span className="rounded-full bg-warning-bg px-3 py-1 text-xs font-semibold capitalize text-warning">
                                            {reviewCase.status.replace(/_/g, ' ')}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-sm text-muted-text">
                                        {reviewCase.paper.title} · {t('Submitted by')} {reviewCase.paper.lecturer} · {t('Revision')} {reviewCase.paper.revisionNumber}
                                    </p>
                                </div>
                                <Button type="button" className="shrink-0" onClick={() => setActiveCaseId(reviewCase.id)}>
                                    {t('Open PDF')}
                                </Button>
                            </article>
                        ))}
                    </section>
                ) : (
                    <section className="rounded-xl border border-border bg-surface px-5 py-14 text-center shadow-[var(--surface-shadow)]">
                        <h2 className="text-lg font-semibold text-ink">{t('No examination papers waiting for review')}</h2>
                        <p className="mt-2 text-sm text-muted-text">{t('Lecturer-submitted examination papers will appear here.')}</p>
                    </section>
                )}
            </div>
        </main>
    );
}

function PaperReviewWorkspace({
    reviewCase,
    onDecision,
}: {
    reviewCase: PaperReviewCase;
    onDecision: (reviewCase: PaperReviewCase, decision: PaperDecision, feedback: string, annotations: PdfReviewAnnotation[]) => void;
}) {
    const { t } = useLocale();
    const [annotations, setAnnotations] = useState<PdfReviewAnnotation[]>([]);
    const [feedback, setFeedback] = useState('');
    const canSubmitDecision = feedback.trim().length >= 3;

    return (
        <article className="overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--surface-shadow)]">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-4">
                <div>
                    <h2 className="font-semibold text-ink">{reviewCase.paper.courseCode} · {reviewCase.paper.courseName}</h2>
                    <p className="mt-1 text-sm text-muted-text">
                        {reviewCase.paper.title} · {t('Submitted by')} {reviewCase.paper.lecturer} · {t('Revision')} {reviewCase.paper.revisionNumber}
                    </p>
                </div>
                <span className="rounded-full bg-warning-bg px-3 py-1 text-xs font-semibold capitalize text-warning">
                    {reviewCase.status.replace(/_/g, ' ')}
                </span>
            </header>
            <div className="grid lg:h-[calc(75vh+6rem)] lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-1">
                <section className="min-w-0 bg-slate-100 p-3 sm:p-5">
                    <h3 className="mb-1 text-sm font-semibold text-ink">{t('Examination paper')}</h3>
                    <p className="mb-3 text-sm text-muted-text">{t('Turn on highlighting, choose a color, then select text in the PDF.')}</p>
                    <PdfReviewViewer
                        url={reviewCase.paper.pdfUrl}
                        annotations={annotations}
                        onTextSelected={(highlight) => setAnnotations((current) => [...current, highlight])}
                        onRemoveAnnotation={(index) => setAnnotations((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                        onUndo={() => setAnnotations((current) => current.slice(0, -1))}
                    />
                </section>
                <aside className="flex min-h-[65vh] flex-col border-t border-border bg-white lg:min-h-0 lg:overflow-hidden lg:border-l lg:border-t-0">
                    <div className="shrink-0 p-5 pb-3">
                        <h3 className="text-lg font-semibold text-navy">{t('Review notes')}</h3>
                        <p className="mt-1 text-sm text-muted-text">{t('Highlights mark passages in the paper. Use overall feedback for your comments.')}</p>
                    </div>

                    <div className="min-h-0 flex-1" aria-hidden="true" />

                    <div className="shrink-0 space-y-3 border-t border-border bg-white p-5 pt-4">
                        <div>
                            <label htmlFor={`paper-review-feedback-${reviewCase.id}`} className="text-sm font-semibold text-ink">
                                {t('Overall feedback for lecturer')}
                            </label>
                            <textarea
                                id={`paper-review-feedback-${reviewCase.id}`}
                                value={feedback}
                                onChange={(event) => setFeedback(event.target.value)}
                                rows={4}
                                maxLength={5000}
                                required
                                className="mt-1 w-full resize-y rounded-lg border border-border bg-white p-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary"
                                placeholder={t('Summarize your decision and any corrections needed.')}
                            />
                        </div>

                        <div className="grid gap-2">
                            <Button type="button" className="bg-success text-surface hover:bg-success" disabled={!canSubmitDecision} onClick={() => onDecision(reviewCase, 'approved', feedback.trim(), annotations)}>
                                {t('Approve paper')}
                            </Button>
                            <Button type="button" variant="outline" className="border-border text-warning hover:bg-warning-bg" disabled={!canSubmitDecision} onClick={() => onDecision(reviewCase, 'revision_requested', feedback.trim(), annotations)}>
                                {t('Request revision')}
                            </Button>
                            <Button type="button" variant="outline" className="border-danger text-danger hover:bg-danger-bg" disabled={!canSubmitDecision} onClick={() => onDecision(reviewCase, 'rejected', feedback.trim(), annotations)}>
                                {t('Reject paper')}
                            </Button>
                        </div>
                    </div>
                </aside>
            </div>
        </article>
    );
}
