import { Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import { AdminNavigation } from '@/components/admin/Navigation';
import { SafeQuestionHtml } from '@/components/SafeQuestionHtml';
import { Button } from '@/components/ui/button';
import { formatMarks } from '@/lib/formatMarks';

interface PaperQuestion {
    id: number;
    revisionId: number;
    questionId: number;
    number: string | null;
    sourceSection: string | null;
    questionType: string | null;
    promptHtml: string;
    marks: number;
}

interface PaperSection {
    code: string;
    title: string | null;
    instructions: string | null;
    marks: number;
    questions: PaperQuestion[];
}

interface Paper {
    id: number;
    title: string;
    sessionLabel: string | null;
    status: string;
    courseCode: string;
    courseTitle: string;
    instructions: string | null;
    durationMinutes: number | null;
    totalMarks: number;
    examDate: string | null;
    examTime: string | null;
    venue: string | null;
    contentHtml: string | null;
    pdfDownloadUrl: string | null;
    pdfPreviewUrl: string | null;
    sections: PaperSection[];
}

interface PageProps {
    [key: string]: unknown;
    paper: Paper;
    flash: { error?: string | null };
}

export default function Show() {
    const { paper, flash } = usePage<PageProps>().props;
    const [generating, setGenerating] = useState(false);

    const retryGeneration = () => {
        setGenerating(true);
        router.post(`/admin/papers/${paper.id}/generate`, {}, {
            onFinish: () => setGenerating(false),
        });
    };

    return (
        <main className="min-h-dvh bg-slate-100 text-slate-900">
            <div className="print:hidden">
                <AdminNavigation />
                <div className="mx-auto flex max-w-5xl justify-between px-4 pt-6 sm:px-6 lg:px-8">
                    <Link href="/admin/papers" className="text-sm font-medium text-blue-800 hover:text-blue-950">
                        ← Back to examination papers
                    </Link>
                    <div className="flex flex-wrap gap-2">
                        {paper.pdfDownloadUrl && (
                            <a href={paper.pdfDownloadUrl} className="inline-flex h-10 items-center rounded-md bg-blue-950 px-4 text-sm font-semibold text-white hover:bg-blue-900">
                                Download PDF
                            </a>
                        )}
                        <Button type="button" variant="outline" disabled={generating} onClick={retryGeneration}>
                            {generating ? 'Generating...' : paper.pdfDownloadUrl ? 'Regenerate PDF' : 'Retry PDF generation'}
                        </Button>
                        <Button type="button" variant="outline" onClick={() => window.print()}>Print preview</Button>
                    </div>
                </div>
            </div>

            {flash?.error && (
                <div className="print:hidden mx-auto mt-4 max-w-5xl rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950" role="alert">
                    {flash.error}
                </div>
            )}

            {paper.pdfPreviewUrl ? (
                <section className="mx-auto mt-5 max-w-7xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm print:hidden">
                    <h1 className="border-b border-slate-200 px-5 py-4 text-base font-semibold text-slate-900">
                        Generated UUM PDF preview
                    </h1>
                    <iframe
                        title={`Generated UUM PDF preview for ${paper.title}`}
                        src={paper.pdfPreviewUrl}
                        className="h-[calc(100vh-12rem)] min-h-[700px] w-full"
                    />
                </section>
            ) : (
            <article className="paper-document mx-auto mt-5 max-w-5xl overflow-hidden border border-slate-200 bg-white shadow-sm print:mt-0 print:border-0 print:shadow-none">
                <header className="border-b-2 border-slate-900 px-6 py-8 text-center sm:px-12">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Examination paper · {paper.courseCode}</p>
                    <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{paper.title}</h1>
                    <p className="mt-2 text-sm text-slate-600">{paper.courseTitle}{paper.sessionLabel ? ` · ${paper.sessionLabel}` : ''}</p>
                    <div className="mt-6 flex flex-wrap justify-center gap-x-8 gap-y-2 text-sm font-medium text-slate-800">
                        {paper.durationMinutes && <span>Duration: {paper.durationMinutes} minutes</span>}
                        {paper.examDate && <span>Date: {paper.examDate}</span>}
                        {paper.examTime && <span>Time: {paper.examTime}</span>}
                        {paper.venue && <span>Venue: {paper.venue}</span>}
                        <span>Maximum marks: {paper.totalMarks}</span>
                    </div>
                </header>

                {!paper.contentHtml && paper.instructions && (
                    <section className="border-b border-slate-200 bg-slate-50 px-6 py-5 sm:px-12">
                        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-800">Instructions</h2>
                        <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{paper.instructions}</p>
                    </section>
                )}

                {paper.contentHtml ? (
                    <div className="px-6 py-8 sm:px-12">
                        <SafeQuestionHtml
                            html={paper.contentHtml}
                            className="space-y-8 text-sm leading-7 text-slate-900 [&_h2]:mb-3 [&_h2]:mt-8 [&_h2]:border-b [&_h2]:border-slate-200 [&_h2]:pb-2 [&_h2]:text-lg [&_h2]:font-bold"
                        />
                    </div>
                ) : (
                    <div className="space-y-10 px-6 py-8 sm:px-12">
                        {paper.sections.map((section) => (
                            <section key={section.code}>
                                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-2">
                                    <h2 className="text-lg font-bold text-slate-950">{section.title || `Section ${section.code}`}</h2>
                                    <p className="text-sm font-semibold text-slate-700">{formatMarks(section.marks)} marks</p>
                                </div>
                                {section.instructions && <p className="mt-3 text-sm text-slate-600">{section.instructions}</p>}
                                <ol className="mt-5 space-y-7">
                                    {section.questions.map((question, index) => (
                                        <li key={question.id} className="break-inside-avoid">
                                            <div className="flex items-start gap-4">
                                                <span className="min-w-8 pt-0.5 font-semibold text-slate-950">{index + 1}.</span>
                                                <div className="min-w-0 flex-1">
                                                    {(question.sourceSection || question.number || question.questionType) && (
                                                        <p className="mb-2 text-xs font-medium text-slate-500">
                                                            {[question.sourceSection ? `Source section ${question.sourceSection}` : null, question.number ? `Question ${question.number}` : null, question.questionType].filter(Boolean).join(' · ')}
                                                        </p>
                                                    )}
                                                    <SafeQuestionHtml html={question.promptHtml} className="text-sm leading-7 text-slate-900" />
                                                </div>
                                                <span className="shrink-0 text-sm font-semibold text-slate-800">[{formatMarks(question.marks)}]</span>
                                            </div>
                                        </li>
                                    ))}
                                </ol>
                            </section>
                        ))}
                    </div>
                )}

                <footer className="border-t border-slate-200 px-6 py-5 text-center text-xs text-slate-500 sm:px-12">
                    End of paper · {paper.totalMarks} marks
                </footer>
            </article>
            )}
        </main>
    );
}
