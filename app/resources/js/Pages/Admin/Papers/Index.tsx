import { Link, router, useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';
import { lazy, Suspense, useMemo, useState } from 'react';

import { AdminNavigation } from '@/components/admin/Navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { formatMarks } from '@/lib/formatMarks';

const QuestionRichTextEditor = lazy(() => import('@/components/lecturer/QuestionRichTextEditor'));

interface Course {
    id: number;
    code: string;
    title: string;
}

interface Question {
    questionId: number;
    revisionId: number;
    courseId: number;
    courseCode: string;
    courseTitle: string;
    author: string;
    status: string;
    promptHtml: string;
    marks: number;
    section: string | null;
    questionNumber: string | null;
    questionType: string | null;
}

interface PaperSummary {
    id: number;
    title: string;
    sessionLabel: string | null;
    status: string;
    totalMarks: number;
    courseCode: string;
    courseTitle: string;
    pdfDownloadUrl: string | null;
}

interface PageProps {
    [key: string]: unknown;
    courses: Course[];
    selectedCourseId: number | null;
    questions: Question[];
    papers: PaperSummary[];
    errors: Record<string, string>;
    flash: { success?: string | null };
}

function plainText(html: string): string {
    return html
        .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;|&#160;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#0?39;|&apos;/gi, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

function escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;',
    })[character] ?? character);
}

export default function Index() {
    const { courses, selectedCourseId, questions, papers, errors, flash } = usePage<PageProps>().props;
    const [search, setSearch] = useState('');
    const [reviewing, setReviewing] = useState(false);
    const [reviewHtml, setReviewHtml] = useState('');
    const { data, setData, post, processing, reset, transform } = useForm({
        course_id: selectedCourseId ? String(selectedCourseId) : '',
        title: '',
        session_label: '',
        duration_minutes: '',
        instructions_text: '',
        examination_date: '',
        examination_time: '',
        venue: '',
        question_revision_ids: [] as number[],
        paper_html: '',
    });

    const availableQuestions = useMemo(() => {
        const term = search.trim().toLocaleLowerCase();
        return questions.filter((question) => {
            if (data.course_id && question.courseId !== Number(data.course_id)) return false;
            if (!term) return true;
            return [
                plainText(question.promptHtml),
                question.courseCode,
                question.courseTitle,
                question.author,
                question.questionType ?? '',
                question.section ?? '',
                question.questionNumber ?? '',
            ].some((value) => value.toLocaleLowerCase().includes(term));
        });
    }, [data.course_id, questions, search]);
    const selectedQuestions = data.question_revision_ids
        .map((revisionId) => questions.find((question) => question.revisionId === revisionId))
        .filter((question): question is Question => question !== undefined);
    const totalMarks = selectedQuestions.reduce((total, question) => total + question.marks, 0);

    const toggleQuestion = (revisionId: number) => {
        const selected = data.question_revision_ids.includes(revisionId);
        setData(
            'question_revision_ids',
            selected
                ? data.question_revision_ids.filter((id) => id !== revisionId)
                : [...data.question_revision_ids, revisionId],
        );
    };

    const beginReview = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const content = selectedQuestions.map((question, index) => {
            const type = question.questionType ? ` · ${escapeHtml(question.questionType)}` : '';
            return `<section><h2>Question ${index + 1}<span> (${formatMarks(question.marks)} marks${type})</span></h2>${question.promptHtml}</section>`;
        }).join('<hr>');
        setReviewHtml(content);
        setReviewing(true);
    };

    const confirmAndGenerate = () => {
        transform((formData) => ({ ...formData, paper_html: reviewHtml }));
        post('/admin/papers', {
            onSuccess: () => {
                setReviewing(false);
                setReviewHtml('');
                reset('title', 'session_label', 'duration_minutes', 'instructions_text', 'examination_date', 'examination_time', 'venue', 'question_revision_ids', 'paper_html');
            },
            onFinish: () => transform((formData) => formData),
        });
    };

    const changeCourse = (courseId: string) => {
        setData((current) => ({ ...current, course_id: courseId, question_revision_ids: [] }));
        setSearch('');
        router.get('/admin/papers', { course_id: courseId }, {
            only: ['questions', 'selectedCourseId'],
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    return (
        <main className="min-h-screen bg-slate-100 text-slate-900">
            <AdminNavigation />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <section className="rounded-2xl bg-blue-950 px-6 py-7 text-white shadow-sm sm:px-8">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">Administrator workspace</p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Examination papers</h1>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-blue-100">
                        Review the saved question bank across courses and assemble controlled examination drafts.
                    </p>
                </section>

                {flash?.success && (
                    <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
                        {flash.success}
                    </div>
                )}

                <form onSubmit={beginReview} className="mt-6 space-y-6">
                    {!reviewing ? (
                        <>
                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-950">Paper setup</h2>
                                <p className="mt-1 text-sm text-slate-600">Set the examination information before selecting questions.</p>
                            </div>
                            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-900">New draft</span>
                        </div>
                        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            <label className="block text-sm font-medium text-slate-700" htmlFor="paper-title">
                                Paper title
                                <Input id="paper-title" className="mt-1" value={data.title} onChange={(event) => setData('title', event.target.value)} placeholder="e.g. Final Examination" required />
                            </label>
                            <label className="block text-sm font-medium text-slate-700" htmlFor="paper-course">
                                Course
                                <SelectField
                                    id="paper-course"
                                    className="mt-1"
                                    value={data.course_id}
                                    onChange={(event) => changeCourse(event.target.value)}
                                >
                                    {courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}
                                </SelectField>
                            </label>
                            <label className="block text-sm font-medium text-slate-700" htmlFor="paper-session">
                                Session label <span className="font-normal text-slate-500">(optional)</span>
                                <Input id="paper-session" className="mt-1" value={data.session_label} onChange={(event) => setData('session_label', event.target.value)} placeholder="e.g. Semester 1, 2026/2027" />
                            </label>
                            <label className="block text-sm font-medium text-slate-700" htmlFor="paper-duration">
                                Duration in minutes <span className="font-normal text-slate-500">(optional)</span>
                                <Input id="paper-duration" type="number" min="1" max="1440" className="mt-1" value={data.duration_minutes} onChange={(event) => setData('duration_minutes', event.target.value)} placeholder="120" />
                            </label>
                            <label className="block text-sm font-medium text-slate-700" htmlFor="paper-date">
                                Examination date <span className="font-normal text-slate-500">(optional)</span>
                                <Input id="paper-date" type="date" className="mt-1" value={data.examination_date} onChange={(event) => setData('examination_date', event.target.value)} />
                            </label>
                            <label className="block text-sm font-medium text-slate-700" htmlFor="paper-time">
                                Examination time <span className="font-normal text-slate-500">(optional)</span>
                                <Input id="paper-time" type="time" className="mt-1" value={data.examination_time} onChange={(event) => setData('examination_time', event.target.value)} />
                            </label>
                            <label className="block text-sm font-medium text-slate-700" htmlFor="paper-venue">
                                Venue <span className="font-normal text-slate-500">(optional)</span>
                                <Input id="paper-venue" className="mt-1" value={data.venue} onChange={(event) => setData('venue', event.target.value)} placeholder="e.g. Examination Hall A" />
                            </label>
                        </div>
                        <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor="paper-instructions">
                            Candidate instructions <span className="font-normal text-slate-500">(optional)</span>
                            <textarea
                                id="paper-instructions"
                                rows={3}
                                value={data.instructions_text}
                                onChange={(event) => setData('instructions_text', event.target.value)}
                                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                                placeholder="Instructions displayed at the start of the paper..."
                            />
                        </label>
                    </section>

                    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 p-5 sm:px-6">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-950">Saved questions</h2>
                                <p className="mt-1 text-sm text-slate-600">Current question revisions from the selected course, authored by lecturers.</p>
                            </div>
                            <label className="w-full sm:w-72">
                                <span className="sr-only">Search questions</span>
                                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search text, author, or number..." />
                            </label>
                        </div>

                        {availableQuestions.length ? (
                            <ul className="divide-y divide-slate-100">
                                {availableQuestions.map((question) => {
                                    const checked = data.question_revision_ids.includes(question.revisionId);
                                    const prompt = plainText(question.promptHtml);

                                    return (
                                        <li key={question.revisionId}>
                                            <label className={`flex cursor-pointer items-start gap-4 p-5 transition-colors sm:px-6 ${checked ? 'bg-blue-50/60' : 'hover:bg-slate-50'}`}>
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleQuestion(question.revisionId)}
                                                    className="mt-1 size-4 rounded border-slate-300 text-blue-800 focus:ring-blue-700"
                                                    aria-label={`Select question ${question.questionNumber ?? question.questionId}`}
                                                />
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex flex-wrap items-center gap-2">
                                                        <span className="font-semibold text-slate-950">
                                                            {question.section ? `Section ${question.section} · ` : ''}
                                                            {question.questionNumber ? `Question ${question.questionNumber}` : `Question #${question.questionId}`}
                                                        </span>
                                                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-600">{question.status.replace(/_/g, ' ')}</span>
                                                    </span>
                                                    <span className="mt-2 block text-sm leading-6 text-slate-700">{prompt || 'This question has no readable text.'}</span>
                                                    <span className="mt-2 block text-xs text-slate-500">
                                                        {question.questionType ?? 'Question'} · {formatMarks(question.marks)} marks · Author: {question.author}
                                                    </span>
                                                </span>
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : (
                            <div className="px-6 py-14 text-center">
                                <h3 className="font-semibold text-slate-950">
                                    {!courses.length ? 'No courses available' : questions.length ? 'No matching questions' : 'No saved questions'}
                                </h3>
                                <p className="mt-2 text-sm text-slate-600">
                                    {!courses.length
                                        ? 'Create a course before preparing an examination paper.'
                                        : questions.length
                                          ? 'Try another search or select a different course.'
                                          : 'Lecturer-authored questions will appear here once saved.'}
                                </p>
                            </div>
                        )}
                    </section>

                    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:px-6">
                        <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
                            <p className="text-sm text-slate-600">Questions selected <strong className="ml-1 text-slate-950">{selectedQuestions.length}</strong></p>
                            <p className="text-sm text-slate-600">Total marks <strong className="ml-1 text-lg text-blue-950">{formatMarks(totalMarks)}</strong></p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                            {Object.entries(errors).map(([field, message]) => (
                                <p key={field} className="text-sm text-red-700" role="alert">{message}</p>
                            ))}
                            <Button type="submit" disabled={processing || !courses.length || !selectedQuestions.length}>
                                {processing ? 'Creating draft...' : 'Create paper draft'}
                            </Button>
                        </div>
                    </section>
                        </>
                    ) : (
                        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                            <header className="flex flex-wrap items-start justify-between gap-4">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">Final review</p>
                                    <h2 className="mt-1 text-2xl font-semibold text-slate-950">{data.title}</h2>
                                    <p className="mt-2 text-sm text-slate-600">
                                        {courses.find((course) => String(course.id) === data.course_id)?.code} · {selectedQuestions.length} questions · {formatMarks(totalMarks)} marks
                                    </p>
                                </div>
                                <Button type="button" variant="outline" onClick={() => setReviewing(false)}>Back to setup</Button>
                            </header>
                            <div className="grid gap-2 rounded-lg bg-slate-50 p-4 text-sm text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
                                <p><strong>Session:</strong> {data.session_label || 'Not specified'}</p>
                                <p><strong>Duration:</strong> {data.duration_minutes ? `${data.duration_minutes} minutes` : 'Not specified'}</p>
                                <p><strong>Date & time:</strong> {[data.examination_date, data.examination_time].filter(Boolean).join(' ') || 'Not specified'}</p>
                                <p><strong>Venue:</strong> {data.venue || 'Not specified'}</p>
                            </div>
                            <div className="overflow-hidden rounded-lg border border-slate-200">
                                <Suspense fallback={<div className="p-6 text-sm text-slate-600">Loading paper editor...</div>}>
                                    <QuestionRichTextEditor
                                        id="paper-review-editor"
                                        value={reviewHtml}
                                        onChange={setReviewHtml}
                                        placeholder="Review and edit the full examination paper..."
                                        height={720}
                                    />
                                </Suspense>
                            </div>
                            {Object.entries(errors).map(([field, message]) => (
                                <p key={field} className="text-sm text-red-700" role="alert">{message}</p>
                            ))}
                            <footer className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
                                <p className="text-xs leading-5 text-slate-500">Review the complete paper in one editor. Your changes are saved with the examination and sent to the PDF generator.</p>
                                <Button type="button" disabled={processing} onClick={confirmAndGenerate}>
                                    {processing ? 'Generating PDF...' : 'Konfirmasi & Generate PDF'}
                                </Button>
                            </footer>
                        </section>
                    )}
                </form>

                <section className="mt-9">
                    <div>
                        <h2 className="text-xl font-semibold text-slate-950">Existing papers</h2>
                        <p className="mt-1 text-sm text-slate-600">Open an examination draft to review its printable paper preview.</p>
                    </div>
                    {papers.length ? (
                        <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                            {papers.map((paper) => (
                                <li key={paper.id}>
                                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow">
                                        <Link href={`/admin/papers/${paper.id}`} className="block">
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <p className="font-semibold text-slate-950">{paper.title}</p>
                                                    <p className="mt-1 text-sm text-slate-600">{paper.courseCode} · {paper.courseTitle}</p>
                                                </div>
                                                <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${paper.status === 'generated' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>{paper.status}</span>
                                            </div>
                                            <p className="mt-4 text-sm text-slate-500">{paper.sessionLabel || 'No session label'} · {paper.totalMarks} marks</p>
                                        </Link>
                                        {paper.pdfDownloadUrl && (
                                            <a href={paper.pdfDownloadUrl} className="mt-4 inline-flex text-sm font-semibold text-blue-800 hover:text-blue-950">
                                                Download PDF
                                            </a>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                            No examination papers have been assembled yet.
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
