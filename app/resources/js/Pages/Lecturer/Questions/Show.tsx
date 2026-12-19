import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { SafeQuestionHtml } from '@/components/SafeQuestionHtml';
import { Button } from '@/components/ui/button';
import { formatMarks } from '@/lib/formatMarks';

interface QuestionDetails {
    id: number;
    status: string;
    owner: string | null;
    isOwner: boolean;
    canEdit: boolean;
    course: { code: string; title: string };
    revision: {
        number: number;
        questionType: string | null;
        prompt: string;
        suggestedAnswer: string | null;
        markingScheme: string | null;
        optionsAvailable: boolean;
        options: { text: string; isCorrect: boolean }[];
        parts: {
            promptText: string;
            marks: number;
            suggestedAnswer: string | null;
            answerSpaceCm: number | null;
        }[];
        marks: string;
        difficulty: string | null;
        section: string | null;
        questionNumber: string | null;
        topics: string[];
        clos: { code: string; description: string }[];
    } | null;
}

interface ShowPageProps {
    [key: string]: unknown;
    question: QuestionDetails;
    flash: { success?: string | null };
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div>
            <dt className="text-sm font-medium text-muted-text">{label}</dt>
            <dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-ink">{children || 'Not provided'}</dd>
        </div>
    );
}

export default function Show() {
    const { question, flash } = usePage<ShowPageProps>().props;
    const revision = question.revision;

    return (
        <main className="workspace-page flex-1 bg-background text-ink">
            <LecturerNavigation />
            <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
                <Link
                    href="/lecturer/questions"
                    aria-label="Back to Question Bank"
                    className="inline-flex items-center text-xl font-medium text-primary hover:text-navy"
                >
                    ←
                </Link>

                {flash?.success && (
                    <div className="mt-5 rounded-lg border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">
                        {flash.success}
                    </div>
                )}

                <section className="mt-5 rounded-xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)] sm:p-7">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                                {question.course.code} · {question.course.title}
                            </p>
                            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-navy">Question details</h1>
                            <p className="mt-2 text-sm text-muted-text">
                                Revision {revision?.number ?? 0} · {question.status.replace(/_/g, ' ')} · Owner: {question.isOwner ? 'You' : question.owner ?? 'Lecturer'}
                            </p>
                            {!question.isOwner && <p className="mt-1 text-xs font-medium text-muted-text">Available to lecturers in this course · Read only</p>}
                        </div>
                        {question.canEdit && (
                            <Button asChild>
                                <Link href={`/lecturer/questions/${question.id}/edit`}>Edit question</Link>
                            </Button>
                        )}
                    </div>

                    {revision ? (
                        <dl className="mt-7 grid gap-6 border-t border-border pt-6">
                            <Detail label="Question prompt">
                                <SafeQuestionHtml html={revision.prompt} />
                            </Detail>
                            {revision.options.length > 0 && (
                                <div>
                                    <dt className="text-sm font-medium text-muted-text">Answer options</dt>
                                    <dd className="mt-2 space-y-2 text-sm text-ink">
                                        {revision.options.map((option, index) => (
                                            <p key={`${index}-${option.text}`} className="flex items-start gap-2">
                                                <span className="font-medium">{String.fromCharCode(65 + index)}.</span>
                                                <SafeQuestionHtml html={option.text} />
                                                {option.isCorrect && <span className="font-medium text-success">Correct answer</span>}
                                            </p>
                                        ))}
                                    </dd>
                                </div>
                            )}
                            {!revision.optionsAvailable && revision.questionType?.toLowerCase().includes('multiple') && (
                                <p className="text-sm text-warning" role="status">
                                    Answer options are unavailable because the question options database table has not been installed.
                                </p>
                            )}
                            {revision.parts.length > 0 && (
                                <div>
                                    <dt className="text-sm font-medium text-muted-text">Question parts</dt>
                                    <dd className="mt-2 space-y-3">
                                        {revision.parts.map((part, index) => (
                                            <div key={`${index}-${part.promptText}`} className="rounded-lg border border-border bg-background p-3">
                                                <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-ink">
                                                    <span>({String.fromCharCode(97 + index)})</span>
                                                    <span>{formatMarks(part.marks)} marks</span>
                                                </div>
                                                <div className="mt-2 text-sm leading-6 text-ink">
                                                    <SafeQuestionHtml html={part.promptText} />
                                                </div>
                                                {part.answerSpaceCm !== null && (
                                                    <p className="mt-2 text-xs text-muted-text">Answer space: {formatMarks(part.answerSpaceCm)} cm</p>
                                                )}
                                                {question.isOwner && part.suggestedAnswer && (
                                                    <div className="mt-3 border-t border-border pt-3">
                                                        <p className="text-xs font-semibold text-muted-text">Suggested answer</p>
                                                        <SafeQuestionHtml html={part.suggestedAnswer} />
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </dd>
                                </div>
                            )}
                            <div className="grid gap-6 sm:grid-cols-3">
                                <Detail label="Question type">{revision.questionType}</Detail>
                                <Detail label="Marks">{formatMarks(revision.marks)}</Detail>
                                <Detail label="Section">{revision.section}</Detail>
                                <Detail label="Question number">{revision.questionNumber}</Detail>
                            </div>
                            <Detail label="Topics">{revision.topics.join(', ')}</Detail>
                            <Detail label="Course Learning Outcomes">
                                {revision.clos.map((clo) => `${clo.code}: ${clo.description}`).join('\n')}
                            </Detail>
                            {question.isOwner && <Detail label="Suggested answer">{revision.suggestedAnswer}</Detail>}
                            {question.isOwner && <Detail label="Marking scheme">{revision.markingScheme}</Detail>}
                        </dl>
                    ) : (
                        <p className="mt-7 border-t border-border pt-6 text-sm text-muted-text">
                            This question does not have a current revision.
                        </p>
                    )}
                </section>
            </div>
        </main>
    );
}
