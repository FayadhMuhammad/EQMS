import { Link, router, useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { formatMarks } from '@/lib/formatMarks';

interface QuestionRow {
    id: number;
    status: string;
    prompt: string | null;
    marks: string | null;
    difficulty: string | null;
    questionNumber: string | null;
    questionType: string | null;
    topic: string;
    clo: string;
    owner: string | null;
    isOwner: boolean;
    paperCount: number;
    canEdit: boolean;
    canDelete: boolean;
    course: { code: string; title: string } | null;
}

interface FilterData {
    search: string;
    status: string;
    course_id: string;
    question_type_id: string;
    difficulty: string;
    topic_id: string;
    clo_id: string;
    only_mine: boolean;
}

interface PaginationLink {
    url: string | null;
    label: string;
    active: boolean;
}

interface PageProps {
    [key: string]: unknown;
    questions: {
        data: QuestionRow[];
        current_page: number;
        last_page: number;
        total: number;
        links: PaginationLink[];
    };
    filters: FilterData;
    statuses: string[];
    courses: { id: number; code: string }[];
    questionTypes: { id: number; name: string }[];
    difficulties: string[];
    topics: { id: number; name: string; courseCode: string }[];
    clos: { id: number; code: string; courseCode: string }[];
    flash: { success?: string | null; error?: string | null };
}

function formatDate(value: string | null): string {
    if (!value) return 'Date unavailable';

    return new Intl.DateTimeFormat('en-MY', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value));
}

function labelText(value: string): string {
    return value
        .replace(/<[^>]*>/g, '')
        .replace(/&laquo;/g, '«')
        .replace(/&raquo;/g, '»')
        .trim();
}

function summarizePrompt(value: string | null): string {
    if (!value) {
        return '';
    }

    const html = value
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<\/(?:p|div|li|h[1-6]|tr|blockquote|pre|td|th)>/gi, ' ');
    const text = html
        .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;|&#160;|&#xA0;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'");

    const summary = text.replace(/\s+/g, ' ').trim();
    if (summary.length <= 180) {
        return summary;
    }

    const truncated = summary.slice(0, 177);
    const lastSpace = truncated.lastIndexOf(' ');

    return `${truncated.slice(0, lastSpace > 130 ? lastSpace : 177).trimEnd()}…`;
}

export default function Index() {
    const { auth, questions, filters, statuses, courses, questionTypes, difficulties, topics, clos, flash } = usePage<PageProps>().props;
    const { data, setData, get, processing } = useForm(filters);

    const search = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        get('/lecturer/questions', { preserveState: true, preserveScroll: true });
    };

    const deleteQuestion = (question: QuestionRow) => {
        const prompt = question.paperCount > 0
            ? `Remove question ${question.questionNumber ?? `#${question.id}`} from the bank? Existing examination papers will keep their saved question revision.`
            : `Delete question ${question.questionNumber ?? `#${question.id}`}? This cannot be undone.`;
        if (!window.confirm(prompt)) {
            return;
        }

        router.delete(`/lecturer/questions/${question.id}`, { preserveScroll: true });
    };

    return (
        <main className="flex-1 bg-slate-100 text-slate-900">
            <LecturerNavigation />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Question bank</h1>
                        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                            Browse questions across the Question Bank. Other lecturers’ questions are read-only.
                        </p>
                    </div>
                    <Button asChild>
                        <Link href="/lecturer/questions/create">New question</Link>
                    </Button>
                </header>

                {flash?.success && (
                    <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
                        {flash.success}
                    </div>
                )}
                {flash?.error && (
                    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="alert">
                        {flash.error}
                    </div>
                )}

                <form onSubmit={search} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                        <div className="min-w-0 xl:col-span-2">
                            <label htmlFor="question-search" className="text-xs font-medium text-slate-700">Search</label>
                            <Input
                                id="question-search"
                                value={data.search}
                                onChange={(event) => setData('search', event.target.value)}
                                placeholder="Search question text"
                                className="mt-1 h-10"
                            />
                        </div>
                        <div className="min-w-0">
                            <label htmlFor="question-course" className="text-xs font-medium text-slate-700">Course</label>
                            <SelectField id="question-course" containerClassName="mt-1" className="h-10 px-2.5 pr-8 text-sm" value={data.course_id} onChange={(event) => setData('course_id', event.target.value)}>
                                <option value="">All courses</option>
                                {courses.map((course) => <option key={course.id} value={course.id}>{course.code}</option>)}
                            </SelectField>
                        </div>
                        <div className="min-w-0">
                            <label htmlFor="question-type" className="text-xs font-medium text-slate-700">Type</label>
                            <SelectField id="question-type" containerClassName="mt-1" className="h-10 px-2.5 pr-8 text-sm" value={data.question_type_id} onChange={(event) => setData('question_type_id', event.target.value)}>
                                <option value="">All types</option>
                                {questionTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                            </SelectField>
                        </div>
                        <div className="min-w-0">
                            <label htmlFor="question-difficulty" className="text-xs font-medium text-slate-700">Difficulty</label>
                            <SelectField id="question-difficulty" containerClassName="mt-1" className="h-10 px-2.5 pr-8 text-sm" value={data.difficulty} onChange={(event) => setData('difficulty', event.target.value)}>
                                <option value="">All levels</option>
                                {difficulties.map((difficulty) => <option key={difficulty} value={difficulty}>{difficulty}</option>)}
                            </SelectField>
                        </div>
                        <div className="min-w-0">
                            <label htmlFor="question-topic" className="text-xs font-medium text-slate-700">Topic</label>
                            <SelectField id="question-topic" containerClassName="mt-1" className="h-10 px-2.5 pr-8 text-sm" value={data.topic_id} onChange={(event) => setData('topic_id', event.target.value)}>
                                <option value="">All topics</option>
                                {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.courseCode}: {topic.name}</option>)}
                            </SelectField>
                        </div>
                        <div className="min-w-0">
                            <label htmlFor="question-clo" className="text-xs font-medium text-slate-700">CLO</label>
                            <SelectField id="question-clo" containerClassName="mt-1" className="h-10 px-2.5 pr-8 text-sm" value={data.clo_id} onChange={(event) => setData('clo_id', event.target.value)}>
                                <option value="">All CLOs</option>
                                {clos.map((clo) => <option key={clo.id} value={clo.id}>{clo.courseCode}: {clo.code}</option>)}
                            </SelectField>
                        </div>
                        <div className="min-w-0">
                            <label htmlFor="question-status" className="text-xs font-medium text-slate-700">Status</label>
                            <SelectField id="question-status" containerClassName="mt-1" className="h-10 px-2.5 pr-8 text-sm" value={data.status} onChange={(event) => setData('status', event.target.value)}>
                                <option value="">All statuses</option>
                                {statuses.map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}
                            </SelectField>
                        </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                        <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                            <input
                                type="checkbox"
                                checked={data.only_mine}
                                onChange={(event) => setData('only_mine', event.target.checked)}
                                className="size-4 rounded border-slate-300 text-blue-800 focus:ring-blue-700"
                            />
                            Only my questions
                        </label>
                        <div className="flex items-center gap-4">
                            <Link href="/lecturer/questions" className="text-sm font-medium text-blue-800 underline-offset-4 hover:underline">
                                Reset filters
                            </Link>
                            <Button type="submit" size="sm" disabled={processing}>
                                {processing ? 'Searching…' : 'Apply filters'}
                            </Button>
                        </div>
                    </div>
                </form>

                <section aria-label="Questions" className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    {questions.data.length === 0 ? (
                        <div className="px-4 py-14 text-center sm:px-6">
                            <h2 className="text-lg font-semibold text-slate-950">No questions found</h2>
                            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600">Adjust your filters or create a new question.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[980px] table-fixed border-collapse text-left text-sm lg:min-w-0">
                                <caption className="sr-only">Questions you own or that have been shared with you</caption>
                                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                                    <tr>
                                        <th scope="col" className="w-14 px-2.5 py-3">#</th>
                                        <th scope="col" className="w-24 px-2.5 py-3">Course</th>
                                        <th scope="col" className="w-[30%] px-2.5 py-3">Question</th>
                                        <th scope="col" className="w-16 px-2.5 py-3">Marks</th>
                                        <th scope="col" className="w-24 px-2.5 py-3">Difficulty</th>
                                        <th scope="col" className="w-[13%] px-2.5 py-3">Topic</th>
                                        <th scope="col" className="w-20 px-2.5 py-3">CLO</th>
                                        <th scope="col" className="w-24 px-2.5 py-3">Owner</th>
                                        <th scope="col" className="w-32 px-2 py-3">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {questions.data.map((question) => (
                                        <tr key={question.id} className="align-top hover:bg-slate-50/70">
                                            <td className="whitespace-nowrap px-2.5 py-3.5 font-medium text-slate-700">{question.questionNumber || question.id}</td>
                                            <td className="break-words px-2.5 py-3.5 text-slate-700">{question.course?.code ?? 'Unavailable'}</td>
                                            <td className="break-words px-2.5 py-3.5">
                                                <Link href={`/lecturer/questions/${question.id}`} className="line-clamp-4 font-medium leading-5 text-slate-900 hover:text-blue-800 hover:underline">
                                                    {summarizePrompt(question.prompt) || `Question #${question.id}`}
                                                </Link>
                                                <p className="mt-1 text-xs text-slate-500">
                                                    {[question.questionType, question.status.replace(/_/g, ' ')].filter(Boolean).join(' · ')}
                                                </p>
                                            </td>
                                            <td className="whitespace-nowrap px-2.5 py-3.5 text-slate-700">{formatMarks(question.marks) || '—'}</td>
                                            <td className="whitespace-nowrap px-2.5 py-3.5">
                                                {question.difficulty ? (
                                                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-900">{question.difficulty}</span>
                                                ) : <span className="text-slate-400">—</span>}
                                            </td>
                                            <td className="break-words px-2.5 py-3.5 text-slate-700">{question.topic || <span className="text-slate-400">—</span>}</td>
                                            <td className="break-words px-2.5 py-3.5 text-slate-700">{question.clo || <span className="text-slate-400">—</span>}</td>
                                            <td className="break-words px-2.5 py-3.5 text-slate-700">{question.isOwner ? 'You' : question.owner ?? 'Lecturer'}</td>
                                            <td className="whitespace-nowrap px-2 py-3.5">
                                                <div className="flex items-center gap-1">
                                                    <Link
                                                        href={`/lecturer/questions/${question.id}`}
                                                        className="text-sm font-medium text-blue-800 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
                                                    >
                                                        View
                                                    </Link>
                                                    {question.canEdit && (
                                                        <Button
                                                            asChild
                                                            variant="ghost"
                                                            size="icon"
                                                            className="size-8 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                                                        >
                                                            <Link
                                                                href={`/lecturer/questions/${question.id}/edit`}
                                                                aria-label={`Edit question ${question.questionNumber || question.id}`}
                                                                title="Edit question"
                                                            >
                                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                                    <path d="m15 5 4 4M4 20l4.5-1 10.7-10.7a2.12 2.12 0 0 0-3-3L5.5 16 4 20Z" />
                                                                </svg>
                                                            </Link>
                                                        </Button>
                                                    )}
                                                    {question.canEdit && (
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            className="size-8 rounded-md text-red-700 hover:bg-red-50 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-100 disabled:text-red-600"
                                                            title={question.paperCount > 0 ? `Remove from bank; saved revisions in ${question.paperCount} paper${question.paperCount === 1 ? '' : 's'} are preserved` : 'Delete question'}
                                                            aria-label={`Delete question ${question.questionNumber || question.id}`}
                                                            onClick={() => deleteQuestion(question)}
                                                        >
                                                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                                <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6" />
                                                            </svg>
                                                        </Button>
                                                    )}
                                                </div>
                                                {question.canEdit && !question.canDelete && (
                                                    <p className="mt-1 text-xs text-slate-500">
                                                        In {question.paperCount} paper{question.paperCount === 1 ? '' : 's'} · saved revisions will be preserved
                                                    </p>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                {questions.last_page > 1 && (
                    <nav aria-label="Question Bank pages" className="mt-5 flex flex-wrap justify-center gap-2">
                        {questions.links.map((link, index) => {
                            const className = `rounded-md border px-3 py-2 text-sm ${
                                link.active
                                    ? 'border-blue-900 bg-blue-950 text-white'
                                    : link.url
                                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                        : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                            }`;

                            return link.url ? (
                                <Link
                                    key={`${link.label}-${index}`}
                                    href={link.url}
                                    preserveScroll
                                    aria-current={link.active ? 'page' : undefined}
                                    className={className}
                                >
                                    {labelText(link.label)}
                                </Link>
                            ) : (
                                <span
                                    key={`${link.label}-${index}`}
                                    aria-disabled="true"
                                    className={className}
                                >
                                    {labelText(link.label)}
                                </span>
                            );
                        })}
                    </nav>
                )}
                <p className="mt-4 text-center text-xs text-slate-500">
                    Showing {questions.data.length} of {questions.total} questions
                </p>
            </div>
        </main>
    );
}
