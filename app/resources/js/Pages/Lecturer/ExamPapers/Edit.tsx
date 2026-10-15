import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { SafeQuestionHtml } from '@/components/SafeQuestionHtml';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { formatMarks } from '@/lib/formatMarks';

interface Question {
    questionId: number;
    questionRevisionId: number;
    promptHtml: string;
    defaultMarks: number;
    marks: number;
    partCount: number;
    partMarks: number[];
    partAnswerSpacesCm: (number | null)[];
    answerSpaceCm: number | null;
    level: string | null;
    topicNames: string[];
    cloCodes: string[];
}

interface Section {
    key: string;
    title: string;
    instructions: string;
    questions: Question[];
}

interface PaperState {
    details: {
        courseId: number | string;
        examType: string;
        semesterName: string;
        session: string;
        venue: string;
        date: string;
        startTime: string;
        durationMinutes: number | string;
        answerInSpace: boolean;
        templateDefinitionId: number | string;
    };
    sections: Section[];
}

interface TemplateOption {
    id: number;
    name: string;
    isDefault: boolean;
    answerSpacePerMark: number;
    minAnswerSpace: number;
}

interface PageProps {
    [key: string]: unknown;
    paper: { id: number; title: string; status: string; revisionNumber: number; latestPdfUrl?: string | null } | null;
    initialState: PaperState;
    courses: { id: number; code: string; title: string }[];
    templates: TemplateOption[];
    pickerQuestions: Question[];
    flash: { success?: string | null; error?: string | null };
    errors: Record<string, string>;
    csrfToken: string;
    generatedPdfs: { revisionNumber: number; createdAt: string | null; url: string }[];
}

function previewText(html: string): string {
    return html
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<\/(?:p|div|li|h[1-6]|tr|blockquote|pre)>/gi, ' ')
        .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;|&#160;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

function safeKey(): string {
    return `section-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function Edit() {
    const { paper, initialState, courses, templates, pickerQuestions: initialPicker, flash, errors, csrfToken, generatedPdfs } = usePage<PageProps>().props;
    const [state, setState] = useState<PaperState>(initialState);
    const initialJson = useRef(JSON.stringify(initialState));
    const [pickerQuestions, setPickerQuestions] = useState(initialPicker);
    const [search, setSearch] = useState('');
    const [topic, setTopic] = useState('');
    const [level, setLevel] = useState('');
    const [clo, setClo] = useState('');
    const [loadingQuestions, setLoadingQuestions] = useState(false);
    const [selectedQuestionIds, setSelectedQuestionIds] = useState<number[]>([]);
    const [targetSection, setTargetSection] = useState(initialState.sections.at(-1)?.key ?? '');
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [pickerError, setPickerError] = useState('');
    const dirty = JSON.stringify(state) !== initialJson.current;
    const course = courses.find((item) => String(item.id) === String(state.details.courseId));
    const selectedTemplate = templates.find((item) => String(item.id) === String(state.details.templateDefinitionId));
    const questionCount = state.sections.reduce((count, section) => count + section.questions.length, 0);
    const totalMarks = state.sections.reduce((total, section) => total + section.questions.reduce((sum, question) => sum + question.marks, 0), 0);
    const targetSectionIndex = state.sections.findIndex((section) => section.key === targetSection);
    const targetSectionLabel = targetSectionIndex >= 0
        ? `Section ${String.fromCharCode(65 + targetSectionIndex)}`
        : 'selected section';
    const addedIds = useMemo(() => new Set(state.sections.flatMap((section) => section.questions.map((question) => question.questionId))), [state.sections]);
    const emptySection = state.sections.find((section) => section.questions.length === 0);
    const filters = useMemo(() => ({
        topics: Array.from(new Set(pickerQuestions.flatMap((question) => question.topicNames))).sort(),
        levels: Array.from(new Set(pickerQuestions.map((question) => question.level).filter((value): value is string => Boolean(value)))).sort(),
        clos: Array.from(new Set(pickerQuestions.flatMap((question) => question.cloCodes))).sort(),
    }), [pickerQuestions]);
    const visibleQuestions = pickerQuestions.filter((question) => {
        const matchesSearch = !search || previewText(question.promptHtml).toLowerCase().includes(search.toLowerCase());
        return matchesSearch
            && (!topic || question.topicNames.includes(topic))
            && (!level || question.level === level)
            && (!clo || question.cloCodes.includes(clo));
    });
    const hasPickerFilters = Boolean(search || topic || level || clo);

    useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => {
            if (!dirty || saving) return;
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty, saving]);

    useEffect(() => {
        const confirmNavigation = (event: MouseEvent) => {
            if (!dirty || saving || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const target = event.target;
            if (!(target instanceof Element)) return;
            const anchor = target.closest('a');
            if (!anchor || anchor.target === '_blank' || anchor.origin !== window.location.origin || anchor.href === window.location.href) return;
            if (!window.confirm('You have unsaved changes. Leave this page?')) {
                event.preventDefault();
                event.stopPropagation();
            }
        };
        document.addEventListener('click', confirmNavigation, true);
        return () => document.removeEventListener('click', confirmNavigation, true);
    }, [dirty, saving]);

    useEffect(() => {
        setTargetSection((current) => state.sections.some((section) => section.key === current)
            ? current
            : state.sections.at(-1)?.key ?? '');
    }, [state.sections]);

    useEffect(() => {
        if (!state.details.courseId) {
            setPickerQuestions([]);
            setSelectedQuestionIds([]);
            setLoadingQuestions(false);
            return;
        }
        let cancelled = false;
        setPickerError('');
        setPickerQuestions([]);
        setSelectedQuestionIds([]);
        setLoadingQuestions(true);
        fetch(`/api/laravel/lecturer/exam-papers/course/${state.details.courseId}/questions`, {
            headers: { Accept: 'application/json' },
            credentials: 'same-origin',
            cache: 'no-store',
        }).then(async (response) => {
            if (!response.ok) throw new Error(`Question bank request failed (${response.status}).`);
            const payload = await response.json() as { questions: Question[] };
            if (!cancelled) setPickerQuestions(payload.questions);
        }).catch((error: unknown) => {
            if (!cancelled) setPickerError(error instanceof Error ? error.message : 'Unable to load questions.');
        }).finally(() => {
            if (!cancelled) setLoadingQuestions(false);
        });
        return () => { cancelled = true; };
    }, [state.details.courseId]);

    const updateDetails = <K extends keyof PaperState['details']>(key: K, value: PaperState['details'][K]) => {
        setState((current) => ({ ...current, details: { ...current.details, [key]: value } }));
    };

    const updateSection = (key: string, values: Partial<Section>) => {
        setState((current) => ({
            ...current,
            sections: current.sections.map((section) => section.key === key ? { ...section, ...values } : section),
        }));
    };

    const addSection = () => {
        const section = {
            key: safeKey(),
            title: `Section ${state.sections.length + 1}`,
            instructions: '',
            questions: [],
        };
        setState((current) => ({ ...current, sections: [...current.sections, section] }));
        setTargetSection(section.key);
    };

    const addSelectedQuestions = () => {
        const selectedQuestions = pickerQuestions.filter((question) => selectedQuestionIds.includes(question.questionId));
        if (!targetSection || selectedQuestions.length === 0 || questionCount + selectedQuestions.length > 60) return;
        setState((current) => ({
            ...current,
            sections: current.sections.map((section) => section.key === targetSection
                ? { ...section, questions: [...section.questions, ...selectedQuestions] }
                : section),
        }));
        setSelectedQuestionIds([]);
    };

    const moveQuestion = (sectionKey: string, index: number, direction: -1 | 1) => {
        setState((current) => ({
            ...current,
            sections: current.sections.map((section) => {
                if (section.key !== sectionKey) return section;
                const next = [...section.questions];
                const destination = index + direction;
                if (destination < 0 || destination >= next.length) return section;
                [next[index], next[destination]] = [next[destination], next[index]];
                return { ...section, questions: next };
            }),
        }));
    };

    const save = () => {
        setSaving(true);
        setSaveError('');
        const url = paper ? `/lecturer/exam-papers/${paper.id}` : '/lecturer/exam-papers';
        const method = paper ? 'put' : 'post';
        router[method](url, state, {
            preserveScroll: true,
            onError: (requestErrors) => setSaveError(Object.values(requestErrors)[0] ?? 'The paper could not be saved.'),
            onFinish: () => setSaving(false),
        });
    };

    const deletePaper = () => {
        if (!paper || !window.confirm(`Delete "${paper.title}"? This cannot be undone.`)) return;
        setDeleting(true);
        router.delete(`/lecturer/exam-papers/${paper.id}`, {
            onSuccess: () => router.get('/lecturer/exam-papers'),
            onError: () => setDeleting(false),
            onFinish: () => setDeleting(false),
        });
    };

    const answerSpace = (question: Question) => {
        if (question.partCount > 0) {
            return question.partMarks.reduce((total, marks, index) => {
                const explicit = question.partAnswerSpacesCm[index];
                return total + (explicit !== null && explicit !== undefined
                    ? explicit
                    : Math.max(selectedTemplate?.minAnswerSpace ?? 2, marks * (selectedTemplate?.answerSpacePerMark ?? 2.5)));
            }, 0);
        }
        if (question.answerSpaceCm !== null) return question.answerSpaceCm;
        return Math.max(selectedTemplate?.minAnswerSpace ?? 2, question.marks * (selectedTemplate?.answerSpacePerMark ?? 2.5));
    };

    const downloadBlockedReason = !paper
        ? 'Save the paper first'
        : dirty
            ? 'Save first'
        : emptySection
            ? `Add a question to "${emptySection.title || 'Untitled section'}" first`
            : questionCount === 0
                ? 'Add questions before downloading'
                : '';
    const title = `${course?.code ?? ''} ${state.details.examType}`.trim() || paper?.title || 'New examination paper';

    return (
        <main className="min-h-dvh flex-1 bg-slate-100 text-slate-900">
            <LecturerNavigation />
            <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
                <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <Link href="/lecturer/exam-papers" className="text-xs font-medium text-blue-800 underline underline-offset-2">Exam Papers</Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-950">{title}</h1>
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium capitalize text-blue-900">{paper?.status ?? 'Draft'}</span>
                            {dirty && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Unsaved changes</span>}
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" disabled={saving || !dirty} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>
                        <span className="group relative">
                            <Button type="button" variant="outline" disabled title={downloadBlockedReason}>Download Marking Scheme</Button>
                            <span className="pointer-events-none absolute right-0 top-full z-20 mt-1 hidden whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-xs text-white group-hover:block">{'Coming soon'}</span>
                        </span>
                        <form
                            method="post"
                            action={paper ? `/api/laravel/lecturer/exam-papers/${paper.id}/generate` : undefined}
                            target="_blank"
                            onSubmit={() => setGenerating(true)}
                        >
                            <input type="hidden" name="_token" value={csrfToken} />
                            <span className="group relative inline-flex">
                                <Button type="submit" disabled={!paper || dirty || generating || Boolean(emptySection) || questionCount === 0} className="bg-blue-800 !text-white hover:bg-blue-700">
                                    {generating ? 'Generating…' : 'Generate Question Paper PDF'}
                                </Button>
                                {downloadBlockedReason && <span className="pointer-events-none absolute right-0 top-full z-20 mt-1 hidden max-w-64 rounded bg-slate-900 px-2 py-1 text-xs text-white group-hover:block">{downloadBlockedReason}</span>}
                            </span>
                        </form>
                        {paper?.latestPdfUrl && (
                            <a href={paper.latestPdfUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50">
                                Open latest PDF
                            </a>
                        )}
                        {paper && <Button type="button" variant="outline" disabled={deleting} onClick={deletePaper}>{deleting ? 'Deleting…' : 'Delete paper'}</Button>}
                    </div>
                </header>

                {generatedPdfs.length > 0 && (
                    <section className="mb-5 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm" aria-label="Generated PDF history">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                            <span className="font-semibold text-slate-800">Generated PDFs:</span>
                            {generatedPdfs.map((pdf, index) => (
                                <a key={`${pdf.revisionNumber}-${index}`} href={pdf.url} target="_blank" rel="noreferrer" className="font-medium text-blue-800 underline underline-offset-2">
                                    Revision {pdf.revisionNumber}{pdf.createdAt ? ` · ${new Date(pdf.createdAt).toLocaleString()}` : ''}
                                </a>
                            ))}
                        </div>
                    </section>
                )}

                {flash?.success && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">{flash.success}</div>}
                {flash?.error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="alert">{flash.error}</div>}
                {saveError && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="alert">{saveError}</div>}
                {Object.values(errors ?? {}).map((message, index) => <div key={`${index}-${message}`} className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="alert">{message}</div>)}

                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
                    <div className="min-w-0 space-y-5">
                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                            <h2 className="text-base font-semibold text-slate-900">Paper details</h2>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                <Field label="Course" id="paper-course">
                                    <SelectField id="paper-course" className="h-10" value={state.details.courseId} disabled={questionCount > 0} onChange={(event) => updateDetails('courseId', event.target.value)}>
                                        {courses.map((item) => <option key={item.id} value={item.id}>{item.code} {item.title}</option>)}
                                    </SelectField>
                                    {questionCount > 0 && <p className="mt-1 text-xs text-slate-500">Course is locked after adding questions.</p>}
                                </Field>
                                <Field label="Template" id="paper-template">
                                    <SelectField id="paper-template" className="h-10" value={state.details.templateDefinitionId} onChange={(event) => updateDetails('templateDefinitionId', event.target.value)}>
                                        {templates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                                    </SelectField>
                                </Field>
                                <Field label="Exam type" id="exam-type"><Input id="exam-type" className="h-10" value={state.details.examType} onChange={(event) => updateDetails('examType', event.target.value)} /></Field>
                                <Field label="Semester" id="semester"><Input id="semester" className="h-10" value={state.details.semesterName} onChange={(event) => updateDetails('semesterName', event.target.value)} /></Field>
                                <Field label="Session" id="session"><Input id="session" className="h-10" value={state.details.session} onChange={(event) => updateDetails('session', event.target.value)} /></Field>
                                <Field label="Venue" id="venue"><Input id="venue" className="h-10" value={state.details.venue} onChange={(event) => updateDetails('venue', event.target.value)} /></Field>
                                <Field label="Date" id="exam-date"><Input id="exam-date" type="date" className="h-10" value={state.details.date} onChange={(event) => updateDetails('date', event.target.value)} /></Field>
                                <Field label="Start time" id="start-time"><Input id="start-time" type="time" className="h-10" value={state.details.startTime} onChange={(event) => updateDetails('startTime', event.target.value)} /></Field>
                                <Field label="Duration (minutes)" id="duration"><Input id="duration" type="number" min={1} max={1440} className="h-10" value={state.details.durationMinutes} onChange={(event) => updateDetails('durationMinutes', event.target.value)} /></Field>
                            </div>
                            <label className="mt-3 inline-flex items-center gap-2 text-sm text-slate-800">
                                <input type="checkbox" checked={state.details.answerInSpace} onChange={(event) => updateDetails('answerInSpace', event.target.checked)} className="size-4 rounded border-slate-300 text-cyan-700 focus:ring-cyan-700" />
                                Answer in space provided
                            </label>
                        </section>

                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="text-base font-semibold text-slate-900">Paper structure</h2>
                                <Button type="button" variant="outline" size="sm" disabled={state.sections.length >= 6} onClick={addSection}>Add section</Button>
                            </div>
                            <div className="mt-4 space-y-5">
                                {state.sections.map((section, sectionIndex) => {
                                    const subtotal = section.questions.reduce((sum, question) => sum + question.marks, 0);
                                    let precedingQuestions = 0;
                                    for (let index = 0; index < sectionIndex; index++) precedingQuestions += state.sections[index].questions.length;
                                    return (
                                        <div key={section.key} className="rounded-lg border border-slate-200 p-3 sm:p-4">
                                            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-end">
                                                <Field label="Section title" id={`section-title-${section.key}`}><Input id={`section-title-${section.key}`} className="h-10" value={section.title} onChange={(event) => updateSection(section.key, { title: event.target.value })} /></Field>
                                                <Field label="Instruction" id={`section-instruction-${section.key}`}><Input id={`section-instruction-${section.key}`} className="h-10" value={section.instructions} onChange={(event) => updateSection(section.key, { instructions: event.target.value })} /></Field>
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="whitespace-nowrap rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-900">{formatMarks(subtotal)} marks</span>
                                                    {state.sections.length > 1 && <Button type="button" variant="outline" size="sm" onClick={() => {
                                                        if (!window.confirm(`Remove "${section.title || 'Untitled section'}" and its questions?`)) return;
                                                        setState((current) => ({ ...current, sections: current.sections.filter((item) => item.key !== section.key) }));
                                                    }}>Remove section</Button>}
                                                </div>
                                            </div>
                                            <ol className="mt-3 divide-y divide-slate-100">
                                                {section.questions.map((question, questionIndex) => (
                                                    <li key={question.questionId} className="grid gap-2 py-3 sm:grid-cols-[1.5rem_minmax(0,1fr)_auto_auto] sm:items-start">
                                                        <span className="pt-0.5 text-sm font-semibold text-slate-900">{precedingQuestions + questionIndex + 1}.</span>
                                                        <div className="min-w-0">
                                                            <p className="line-clamp-2 text-sm leading-5 text-slate-900">{previewText(question.promptHtml)}</p>
                                                            <p className="mt-1 text-xs text-slate-500">{question.partCount > 0 ? `${question.partCount} parts, a to ${String.fromCharCode(96 + question.partCount)}` : `Answer space ${formatMarks(answerSpace(question))} cm`}</p>
                                                        </div>
                                                        <span className="whitespace-nowrap text-sm font-semibold text-slate-800">{formatMarks(question.marks)} marks</span>
                                                        <div className="flex items-center gap-1">
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="icon"
                                                                className="size-8 rounded-md"
                                                                disabled={questionIndex === 0}
                                                                onClick={() => moveQuestion(section.key, questionIndex, -1)}
                                                                aria-label={`Move question ${precedingQuestions + questionIndex + 1} up`}
                                                                title="Move up"
                                                            >
                                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                                    <path d="m7 14 5-5 5 5" />
                                                                </svg>
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="icon"
                                                                className="size-8 rounded-md"
                                                                disabled={questionIndex === section.questions.length - 1}
                                                                onClick={() => moveQuestion(section.key, questionIndex, 1)}
                                                                aria-label={`Move question ${precedingQuestions + questionIndex + 1} down`}
                                                                title="Move down"
                                                            >
                                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                                    <path d="m7 10 5 5 5-5" />
                                                                </svg>
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="icon"
                                                                className="size-8 rounded-md text-red-700 hover:bg-red-50 hover:text-red-800"
                                                                onClick={() => updateSection(section.key, { questions: section.questions.filter((item) => item.questionId !== question.questionId) })}
                                                                aria-label={`Remove question ${precedingQuestions + questionIndex + 1}`}
                                                                title="Remove question"
                                                            >
                                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                                    <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6" />
                                                                </svg>
                                                            </Button>
                                                        </div>
                                                    </li>
                                                ))}
                                            </ol>
                                            {section.questions.length === 0 && <p className="py-3 text-sm text-slate-500">No questions in this section yet.</p>}
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100 px-3 py-2.5 text-sm text-slate-700">
                                <span>{questionCount} questions (numbers are automatic)</span>
                                <strong className="text-slate-900">Total {formatMarks(totalMarks)} marks</strong>
                            </div>
                        </section>
                    </div>

                    <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-24">
                        <h2 className="text-base font-semibold text-slate-900">Add from Question Bank</h2>
                        <label className="mt-3 block text-xs font-medium text-slate-700" htmlFor="picker-section">Add checked questions to</label>
                        <SelectField id="picker-section" className="mt-1 h-10" value={targetSection} onChange={(event) => setTargetSection(event.target.value)}>
                            {state.sections.map((section) => <option key={section.key} value={section.key}>{section.title || 'Untitled section'}</option>)}
                        </SelectField>
                        <label className="mt-3 block text-xs font-medium text-slate-700" htmlFor="picker-search">Search</label>
                        <Input id="picker-search" className="mt-1 h-10" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search question text" />
                        <div className="mt-3 grid grid-cols-3 gap-2">
                            <SelectField aria-label="Filter by topic" className="h-9 px-2 text-xs" value={topic} onChange={(event) => setTopic(event.target.value)}>
                                <option value="">All topics</option>{filters.topics.map((name) => <option key={name} value={name}>{name}</option>)}
                            </SelectField>
                            <SelectField aria-label="Filter by level" className="h-9 px-2 text-xs" value={level} onChange={(event) => setLevel(event.target.value)}>
                                <option value="">All levels</option>{filters.levels.map((name) => <option key={name} value={name}>{name}</option>)}
                            </SelectField>
                            <SelectField aria-label="Filter by CLO" className="h-9 px-2 text-xs" value={clo} onChange={(event) => setClo(event.target.value)}>
                                <option value="">All CLOs</option>{filters.clos.map((name) => <option key={name} value={name}>{name}</option>)}
                            </SelectField>
                        </div>
                        {pickerError && <p className="mt-3 text-sm text-red-700" role="alert">{pickerError}</p>}
                        <div className="mt-3 max-h-[38rem] divide-y divide-slate-100 overflow-y-auto">
                            {visibleQuestions.map((question) => {
                                const alreadyAdded = addedIds.has(question.questionId);
                                const selected = selectedQuestionIds.includes(question.questionId);
                                return (
                                    <article key={question.questionId} className="py-3">
                                        <label className={`flex gap-3 ${alreadyAdded || !targetSection || (questionCount + selectedQuestionIds.length >= 60 && !selected) ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}>
                                            <input
                                                type="checkbox"
                                                checked={!alreadyAdded && selected}
                                                disabled={alreadyAdded || !targetSection || (questionCount + selectedQuestionIds.length >= 60 && !selected)}
                                                onChange={(event) => setSelectedQuestionIds((current) => event.target.checked
                                                    ? [...current, question.questionId]
                                                    : current.filter((questionId) => questionId !== question.questionId))}
                                                aria-label={`Add question: ${previewText(question.promptHtml).slice(0, 100)}`}
                                                className="mt-1 size-4 shrink-0 rounded border-slate-300 text-blue-800 focus:ring-blue-700"
                                            />
                                            <span className="min-w-0">
                                                <span className="block line-clamp-3 text-sm leading-5 text-slate-800">{previewText(question.promptHtml)}</span>
                                                <span className="mt-1 block text-xs text-slate-500">
                                                    {formatMarks(question.marks)} marks{question.partCount ? ` · ${question.partCount} parts` : ''}
                                                    {question.topicNames.length ? ` · ${question.topicNames.join(', ')}` : ''}
                                                    {question.level ? ` · ${question.level}` : ''}
                                                </span>
                                                {alreadyAdded && <span className="mt-1 block text-xs font-medium text-blue-800">Already in paper</span>}
                                                {!targetSection && <span className="mt-1 block text-xs text-red-700">Add a section before selecting questions.</span>}
                                                {!alreadyAdded && questionCount + selectedQuestionIds.length >= 60 && <span className="mt-1 block text-xs text-slate-500">Maximum of 60 questions reached.</span>}
                                            </span>
                                        </label>
                                    </article>
                                );
                            })}
                            {loadingQuestions && <p className="py-5 text-center text-sm text-slate-500">Loading questions for this course…</p>}
                            {!pickerError && !loadingQuestions && visibleQuestions.length === 0 && (
                                <div className="py-5 text-center text-sm text-slate-500">
                                    <p>{hasPickerFilters
                                        ? 'No questions match these filters.'
                                        : 'No readable questions are available for this course. Choose another course or write a new question.'}</p>
                                    {hasPickerFilters && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="mt-2 h-8"
                                            onClick={() => {
                                                setSearch('');
                                                setTopic('');
                                                setLevel('');
                                                setClo('');
                                            }}
                                        >
                                            Clear filters
                                        </Button>
                                    )}
                                </div>
                            )}
                        </div>
                        <Button
                            type="button"
                            className="mt-3 w-full"
                            disabled={!targetSection || selectedQuestionIds.length === 0 || questionCount + selectedQuestionIds.length > 60}
                            onClick={addSelectedQuestions}
                        >
                            Add to {targetSectionLabel}
                        </Button>
                            <Link href="/lecturer/questions/create" target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-medium text-blue-800 underline underline-offset-2">Write a new question</Link>
                        </aside>
                </div>
            </div>
        </main>
    );
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
    return <div className="min-w-0"><label htmlFor={id} className="text-xs font-medium text-slate-700">{label}</label><div className="mt-1">{children}</div></div>;
}
