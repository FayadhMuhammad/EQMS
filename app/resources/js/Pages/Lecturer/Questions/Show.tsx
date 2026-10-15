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
            <dt className="text-sm font-medium text-slate-500">{label}</dt>
            <dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-900">{children || 'Not provided'}</dd>
        </div>
    );
}

export default function Show() {
    const { question, flash } = usePage<ShowPageProps>().props;
    const revision = question.revision;

    return (
        <main className="flex-1 bg-slate-100 text-slate-900">
            <LecturerNavigation />
            <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
                <Link href="/lecturer/questions" className="text-sm font-medium text-blue-800 hover:text-blue-950">
                    ← Back to Question Bank
                </Link>

                {flash?.success && (
                    <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
                        {flash.success}
                    </div>
                )}

                <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-800">
                                {question.course.code} · {question.course.title}
                            </p>
                            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Question details</h1>
                            <p className="mt-2 text-sm text-slate-600">
                                Revision {revision?.number ?? 0} · {question.status.replace(/_/g, ' ')} · Owner: {question.isOwner ? 'You' : question.owner ?? 'Lecturer'}
                            </p>
                            {!question.isOwner && <p className="mt-1 text-xs font-medium text-slate-500">Available to lecturers in this course · Read only</p>}
                        </div>
                        {question.canEdit && (
                            <Button asChild>
                                <Link href={`/lecturer/questions/${question.id}/edit`}>Edit question</Link>
                            </Button>
                        )}
                    </div>

                    {revision ? (
                        <dl className="mt-7 grid gap-6 border-t border-slate-100 pt-6">
                            <Detail label="Question prompt">
                                <SafeQuestionHtml html={revision.prompt} />
                            </Detail>
                            {revision.options.length > 0 && (
                                <div>
                                    <dt className="text-sm font-medium text-slate-500">Answer options</dt>
                                    <dd className="mt-2 space-y-2 text-sm text-slate-900">
                                        {revision.options.map((option, index) => (
                                            <p key={`${index}-${option.text}`} className="flex items-start gap-2">
                                                <span className="font-medium">{String.fromCharCode(65 + index)}.</span>
                                                <SafeQuestionHtml html={option.text} />
                                                {option.isCorrect && <span className="font-medium text-emerald-800">Correct answer</span>}
                                            </p>
                                        ))}
                                    </dd>
                                </div>
                            )}
                            {!revision.optionsAvailable && revision.questionType?.toLowerCase().includes('multiple') && (
                                <p className="text-sm text-amber-800" role="status">
                                    Answer options are unavailable because the question options database table has not been installed.
                                </p>
                            )}
                            {revision.parts.length > 0 && (
                                <div>
                                    <dt className="text-sm font-medium text-slate-500">Question parts</dt>
                                    <dd className="mt-2 space-y-3">
                                        {revision.parts.map((part, index) => (
                                            <div key={`${index}-${part.promptText}`} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                                                <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-800">
                                                    <span>({String.fromCharCode(97 + index)})</span>
                                                    <span>{formatMarks(part.marks)} marks</span>
                                                </div>
                                                <div className="mt-2 text-sm leading-6 text-slate-900">
                                                    <SafeQuestionHtml html={part.promptText} />
                                                </div>
                                                {part.answerSpaceCm !== null && (
                                                    <p className="mt-2 text-xs text-slate-600">Answer space: {formatMarks(part.answerSpaceCm)} cm</p>
                                                )}
                                                {question.isOwner && part.suggestedAnswer && (
                                                    <div className="mt-3 border-t border-slate-200 pt-3">
                                                        <p className="text-xs font-semibold text-slate-600">Suggested answer</p>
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
                        <p className="mt-7 border-t border-slate-100 pt-6 text-sm text-slate-600">
                            This question does not have a current revision.
                        </p>
                    )}
                </section>
            </div>
        </main>
    );
}
