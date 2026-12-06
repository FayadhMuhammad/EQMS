import { router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import { useLocale } from '@/components/LocaleContext';
import { WorkspaceNavigation } from '@/components/WorkspaceNavigation';
import { Button } from '@/components/ui/button';
import { SafeQuestionHtml } from '@/components/SafeQuestionHtml';

interface ModerationQuestion {
    id: number;
    revisionId: number;
    revisionNumber: number;
    prompt: string;
    suggestedAnswer: string | null;
    markingScheme: string | null;
    marks: number;
    difficulty: string | null;
    questionType: string;
    courseCode: string;
    courseName: string;
    lecturer: string;
    topics: string[];
    clos: string[];
    parts: { prompt: string; marks: number; suggestedAnswer: string | null }[];
    options: { text: string; isCorrect: boolean }[];
}

interface ReviewCaseData {
    id: number;
    status: string;
    submittedAt: string | null;
    question: ModerationQuestion;
}

interface ReviewQueueProps {
    [key: string]: unknown;
    auth: { user: { name: string } | null };
    reviewCases: ReviewCaseData[];
    errors: { [key: string]: string | undefined };
    flash: { success?: string | null; error?: string | null };
}

export default function ReviewQueue() {
    const { auth, reviewCases, errors, flash } = usePage<ReviewQueueProps>().props;
    const { t } = useLocale();
    const [feedbackByCase, setFeedbackByCase] = useState<Record<number, string>>({});

    const decide = (reviewCase: ReviewCaseData, decision: 'approved' | 'revision_requested' | 'rejected') => {
        router.post(`/moderator/review-cases/${reviewCase.id}`, {
            decision,
            feedback: feedbackByCase[reviewCase.id] ?? '',
        }, {
            preserveScroll: true,
        });
    };

    return (
        <main className="workspace-page min-h-dvh flex-1 bg-background text-ink">
            <WorkspaceNavigation
                workspaceLabel={t('Moderator workspace')}
                roleLabel={t('Moderator')}
                userName={auth.user?.name ?? t('Moderator')}
                links={[
                    { label: t('Assign Task'), href: '/moderator/assignments', active: false, icon: 'review' },
                    { label: t('Question review'), href: '/moderator/dashboard', active: true, icon: 'questions' },
                    { label: t('Paper review'), href: '/moderator/paper-reviews', active: false, icon: 'papers' },
                ]}
            />
            <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
                <header className="mb-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{t('Question moderation')}</p>
                    <h1 className="mt-1 text-3xl font-semibold tracking-tight text-navy sm:text-4xl">{t('Question review')}</h1>
                    <p className="mt-2 text-sm leading-6 text-muted-text">{t('Review submitted questions, leave feedback, and decide whether each question is approved, needs revision, or is rejected.')}</p>
                </header>

                {flash?.success && <div className="mb-4 rounded-lg border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">{flash.success}</div>}
                {flash?.error && <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{flash.error}</div>}
                {errors.feedback && <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{errors.feedback}</div>}

                {reviewCases.length ? (
                    <div className="space-y-5">
                        {reviewCases.map((reviewCase) => {
                            const question = reviewCase.question;
                            return (
                                <article key={reviewCase.id} className="overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--surface-shadow)]">
                                    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-5 py-4">
                                        <div>
                                            <h2 className="font-semibold text-ink">{question.courseCode} · {question.courseName}</h2>
                                            <p className="mt-1 text-sm text-muted-text">{question.questionType} · {t('Submitted by')} {question.lecturer} · {t('Revision')} {question.revisionNumber}</p>
                                        </div>
                                        <span className="rounded-full bg-warning-bg px-3 py-1 text-xs font-semibold capitalize text-warning">{reviewCase.status.replace(/_/g, ' ')}</span>
                                    </header>
                                    <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
                                        <div className="min-w-0 space-y-4">
                                            <div>
                                                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-text">{t('Question')} · {question.marks} {t('marks')}{question.difficulty ? ` · ${question.difficulty}` : ''}</h3>
                                                <SafeQuestionHtml html={question.prompt} className="prose prose-sm mt-2 rounded-lg border border-border p-4" />
                                            </div>
                                            {question.options.length > 0 && (
                                                <section aria-label={t('Multiple-choice options')} className="space-y-2">
                                                    <h3 className="text-sm font-semibold text-ink">{t('Options and answer key')}</h3>
                                                    {question.options.map((option, index) => (
                                                        <div key={index} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${option.isCorrect ? 'border-border bg-success-bg' : 'border-border bg-surface'}`}>
                                                            <span className="font-semibold text-muted-text">{String.fromCharCode(65 + index)}.</span>
                                                            <SafeQuestionHtml html={option.text} className="prose prose-sm min-w-0 flex-1" />
                                                            {option.isCorrect && <span className="shrink-0 text-xs font-semibold text-success">{t('Correct')}</span>}
                                                        </div>
                                                    ))}
                                                </section>
                                            )}
                                            {question.parts.length > 0 && (
                                                <section className="space-y-2">
                                                    <h3 className="text-sm font-semibold text-ink">{t('Structured parts')}</h3>
                                                    {question.parts.map((part, index) => (
                                                        <div key={index} className="rounded-lg border border-border p-3">
                                                            <SafeQuestionHtml html={part.prompt} className="prose prose-sm" />
                                                            <p className="mt-1 text-xs font-medium text-muted-text">{part.marks} {t('marks')}</p>
                                                            {part.suggestedAnswer && <SafeQuestionHtml html={part.suggestedAnswer} className="prose prose-sm mt-2 border-t border-border pt-2" />}
                                                        </div>
                                                    ))}
                                                </section>
                                            )}
                                            {question.suggestedAnswer && (
                                                <section>
                                                    <h3 className="text-sm font-semibold text-ink">{t('Suggested answer')}</h3>
                                                    <SafeQuestionHtml html={question.suggestedAnswer} className="prose prose-sm mt-2 rounded-lg bg-background p-3" />
                                                </section>
                                            )}
                                            {question.markingScheme && (
                                                <section>
                                                    <h3 className="text-sm font-semibold text-ink">{t('Marking scheme')}</h3>
                                                    <SafeQuestionHtml html={question.markingScheme} className="prose prose-sm mt-2 rounded-lg bg-background p-3" />
                                                </section>
                                            )}
                                        </div>
                                        <aside className="space-y-4">
                                            <div className="rounded-lg border border-border bg-background p-3 text-sm">
                                                <p><span className="font-semibold">{t('Topics:')}</span> {question.topics.join(', ') || '—'}</p>
                                                <p className="mt-2"><span className="font-semibold">{t('CLOs:')}</span> {question.clos.join(', ') || '—'}</p>
                                            </div>
                                            <div>
                                                <label htmlFor={`moderation-feedback-${reviewCase.id}`} className="text-sm font-semibold text-ink">{t('Feedback for lecturer')}</label>
                                                <textarea
                                                    id={`moderation-feedback-${reviewCase.id}`}
                                                    value={feedbackByCase[reviewCase.id] ?? ''}
                                                    onChange={(event) => setFeedbackByCase((current) => ({ ...current, [reviewCase.id]: event.target.value }))}
                                                    rows={5}
                                                    maxLength={5000}
                                                    required
                                                    className="mt-1 w-full rounded-lg border border-border bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary"
                                                    placeholder={t('Explain your moderation decision and any corrections needed.')}
                                                />
                                            </div>
                                            <div className="grid gap-2">
                                                <Button type="button" className="bg-success text-surface hover:bg-success" onClick={() => decide(reviewCase, 'approved')}>{t('Approve question')}</Button>
                                                <Button type="button" variant="outline" className="border-border text-warning hover:bg-warning-bg" onClick={() => decide(reviewCase, 'revision_requested')}>{t('Request revision')}</Button>
                                                <Button type="button" variant="outline" className="border-danger text-danger hover:bg-danger-bg" onClick={() => decide(reviewCase, 'rejected')}>{t('Reject question')}</Button>
                                            </div>
                                        </aside>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                ) : (
                    <section className="rounded-xl border border-border bg-surface px-5 py-14 text-center shadow-[var(--surface-shadow)]">
                        <h2 className="text-lg font-semibold text-ink">{t('No questions waiting for moderation')}</h2>
                        <p className="mt-2 text-sm text-muted-text">{t('Submitted questions will appear here for review.')}</p>
                    </section>
                )}
            </div>
        </main>
    );
}
