import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { useConfirmation } from '@/components/ConfirmationDialog';
import { SafeQuestionHtml } from '@/components/SafeQuestionHtml';
import { Button as SharedButton, type ButtonProps } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { PdfReviewViewer } from '@next/components/PdfReviewViewer';
import type { PdfReviewAnnotation } from '@next/components/PdfReviewViewer';
import { laravelProxyUrl } from '@next/lib/laravel-url';
import { formatMarks } from '@/lib/formatMarks';
import { paperStatusBadgeClass } from '@/lib/paperStatusBadge';
import { cn } from '@/lib/utils';

function Button(props: ButtonProps) {
    return <SharedButton {...props} className={cn(props.className, 'hover:translate-y-0 active:translate-y-0')} />;
}

const MAX_PAPER_QUESTIONS = 10;
const QUESTION_PAGE_SIZE = 6;

interface Question {
    questionId: number;
    questionRevisionId: number;
    promptHtml: string;
    questionTypeLabel: string | null;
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

type PickerQuestionCategory = 'multiple-choice' | 'structured';

function questionCategory(question: Question): PickerQuestionCategory {
    return question.questionTypeLabel === 'Multiple Choice' ? 'multiple-choice' : 'structured';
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
    isCurrent: boolean;
    versionNumber: number | null;
    answerSpacePerMark: number;
    minAnswerSpace: number;
}

interface AssignmentInfo {
    id: number;
    title: string;
    courseCode: string | null;
    courseTitle: string | null;
    examType: string;
    instructions: string;
    dueAt: string | null;
}

interface ReviewAnnotation {
    page: number;
    selectedText: string;
    comment?: string | null;
    color?: PdfReviewAnnotation['color'];
    rects?: PdfReviewAnnotation['rects'];
}

interface PaperReview {
    status: string;
    revisionNumber: number;
    feedback: string | null;
    annotations: ReviewAnnotation[];
    pdfUrl: string | null;
    pdfDownloadUrl: string | null;
}

interface PageProps {
    [key: string]: unknown;
    paper: {
        id: number;
        title: string;
        status: string;
        revisionNumber: number;
        latestPdfUrl?: string | null;
        latestPdfDownloadUrl?: string | null;
    } | null;
    review: PaperReview | null;
    assignment: AssignmentInfo | null;
    initialState: PaperState;
    courses: { id: number; code: string; title: string }[];
    templates: TemplateOption[];
    pickerQuestions: Question[];
    flash: { success?: string | null; error?: string | null };
    errors: Record<string, string>;
    csrfToken: string;
}

interface GeneratedPaper {
    previewUrl: string;
    downloadUrl: string;
    annotations?: PdfReviewAnnotation[];
    title?: string;
}

interface SemesterOption {
    value: string;
    label: string;
}

function getSemesterOptions(session: string): SemesterOption[] {
    const match = /^(\d{4})\/(\d{4})$/.exec(session.trim());
    if (!match || Number(match[2]) !== Number(match[1]) + 1) return [];

    const yearCode = match[1].slice(-2);
    return [
        { value: `A${yearCode}1`, label: 'FIRST SEMESTER' },
        { value: `A${yearCode}2`, label: 'SECOND SEMESTER' },
    ];
}

function semesterForExamDate(session: string, date: string): string | null {
    const options = getSemesterOptions(session);
    const sessionMatch = /^(\d{4})\/(\d{4})$/.exec(session.trim());
    const dateMatch = /^(\d{4})-(\d{2})-\d{2}$/.exec(date);
    if (!sessionMatch || !dateMatch) return null;

    const startYear = Number(sessionMatch[1]);
    const endYear = Number(sessionMatch[2]);
    const examYear = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const firstSemesterDate = examYear === startYear && month >= 9
        || examYear === endYear && month <= 2;
    const secondSemesterDate = examYear === endYear && month >= 4 && month <= 7;
    const semesterNumber = firstSemesterDate ? 1 : secondSemesterDate ? 2 : null;

    return semesterNumber === null ? null : options[semesterNumber - 1]?.value ?? null;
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
    const { paper, review, assignment, initialState, courses, templates, pickerQuestions: initialPicker, flash, errors, csrfToken } = usePage<PageProps>().props;
    const { confirm, dialog } = useConfirmation();
    const [state, setState] = useState<PaperState>(initialState);
    const initialJson = useRef(JSON.stringify(initialState));
    const [pickerQuestions, setPickerQuestions] = useState(initialPicker);
    const [search, setSearch] = useState('');
    const [pickerCategory, setPickerCategory] = useState<PickerQuestionCategory>(() => (
        initialPicker.some((question) => questionCategory(question) === 'structured')
            ? 'structured'
            : initialPicker.some((question) => questionCategory(question) === 'multiple-choice')
                ? 'multiple-choice'
                : 'structured'
    ));
    const [topic, setTopic] = useState('');
    const [level, setLevel] = useState('');
    const [clo, setClo] = useState('');
    const [questionPage, setQuestionPage] = useState(0);
    const [loadingQuestions, setLoadingQuestions] = useState(false);
    const [selectedQuestionIds, setSelectedQuestionIds] = useState<number[]>([]);
    const [targetSection, setTargetSection] = useState(initialState.sections.at(-1)?.key ?? '');
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [generationError, setGenerationError] = useState('');
    const [generatedPaper, setGeneratedPaper] = useState<GeneratedPaper | null>(null);
    const [previewDocument, setPreviewDocument] = useState<GeneratedPaper | null>(null);
    const [saveError, setSaveError] = useState('');
    const [pickerError, setPickerError] = useState('');
    const dirty = JSON.stringify(state) !== initialJson.current;
    const course = courses.find((item) => String(item.id) === String(state.details.courseId));
    const selectedTemplate = templates.find((item) => String(item.id) === String(state.details.templateDefinitionId));
    const semesterOptions = getSemesterOptions(state.details.session);
    const selectedSemesterLabel = semesterOptions.find((option) => option.value === state.details.semesterName)?.label;
    const questionCount = state.sections.reduce((count, section) => count + section.questions.length, 0);
    const totalMarks = state.sections.reduce((total, section) => total + section.questions.reduce((sum, question) => sum + question.marks, 0), 0);
    const targetSectionIndex = state.sections.findIndex((section) => section.key === targetSection);
    const targetSectionLabel = targetSectionIndex >= 0
        ? `Section ${String.fromCharCode(65 + targetSectionIndex)}`
        : 'selected section';
    const addedIds = useMemo(() => new Set(state.sections.flatMap((section) => section.questions.map((question) => question.questionId))), [state.sections]);
    const targetSectionData = state.sections.find((section) => section.key === targetSection);
    const targetSectionCategories = new Set(targetSectionData?.questions.map(questionCategory) ?? []);
    const targetSectionCategory = targetSectionCategories.size === 1 ? Array.from(targetSectionCategories)[0] : null;
    const categoryCounts = useMemo(() => ({
        'multiple-choice': pickerQuestions.filter((question) => questionCategory(question) === 'multiple-choice').length,
        structured: pickerQuestions.filter((question) => questionCategory(question) === 'structured').length,
    }), [pickerQuestions]);
    const emptySection = state.sections.find((section) => section.questions.length === 0);
    const filters = useMemo(() => ({
        topics: Array.from(new Set(pickerQuestions.flatMap((question) => question.topicNames))).sort(),
        levels: Array.from(new Set(pickerQuestions.map((question) => question.level).filter((value): value is string => Boolean(value)))).sort(),
        clos: Array.from(new Set(pickerQuestions.flatMap((question) => question.cloCodes))).sort(),
    }), [pickerQuestions]);
    const visibleQuestions = pickerQuestions.filter((question) => {
        const matchesSearch = !search || previewText(question.promptHtml).toLowerCase().includes(search.toLowerCase());
        return questionCategory(question) === pickerCategory
            && matchesSearch
            && (!topic || question.topicNames.includes(topic))
            && (!level || question.level === level)
            && (!clo || question.cloCodes.includes(clo));
    });
    const questionPageCount = Math.max(1, Math.ceil(visibleQuestions.length / QUESTION_PAGE_SIZE));
    const currentQuestionPage = Math.min(questionPage, questionPageCount - 1);
    const pageQuestions = visibleQuestions.slice(
        currentQuestionPage * QUESTION_PAGE_SIZE,
        (currentQuestionPage + 1) * QUESTION_PAGE_SIZE,
    );
    const targetSectionHasOtherType = Array.from(targetSectionCategories).some((category) => category !== pickerCategory);
    const hasPickerFilters = Boolean(search || topic || level || clo);
    const selectableVisibleQuestions = visibleQuestions.filter((question) => !addedIds.has(question.questionId));
    const selectableVisibleIds = new Set(selectableVisibleQuestions.map((question) => question.questionId));
    const allVisibleSelected = selectableVisibleQuestions.length > 0
        && selectableVisibleQuestions.every((question) => selectedQuestionIds.includes(question.questionId));
    const anyVisibleSelected = selectableVisibleQuestions.some((question) => selectedQuestionIds.includes(question.questionId));
    const selectAllDisabled = !targetSection
        || targetSectionHasOtherType
        || selectableVisibleQuestions.length === 0
        || (questionCount + selectedQuestionIds.length >= MAX_PAPER_QUESTIONS && !anyVisibleSelected);

    useEffect(() => {
        setQuestionPage(0);
    }, [search, topic, level, clo, pickerCategory]);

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
        let confirmationPending = false;
        const confirmNavigation = async (event: MouseEvent) => {
            if (!dirty || saving || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const target = event.target;
            if (!(target instanceof Element)) return;
            const anchor = target.closest('a');
            if (!anchor || anchor.target === '_blank' || anchor.origin !== window.location.origin || anchor.href === window.location.href) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (confirmationPending) return;
            confirmationPending = true;
            const confirmed = await confirm({
                title: 'Leave without saving?',
                message: 'You have unsaved changes. Leave this page?',
                confirmLabel: 'Leave page',
                destructive: true,
            });
            confirmationPending = false;
            if (confirmed) router.get(`${anchor.pathname}${anchor.search}${anchor.hash}`);
        };
        document.addEventListener('click', confirmNavigation, true);
        return () => document.removeEventListener('click', confirmNavigation, true);
    }, [confirm, dirty, saving]);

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
            if (!cancelled) {
                setPickerQuestions(payload.questions);
                setPickerCategory((current) => {
                    if (payload.questions.some((question) => questionCategory(question) === current)) return current;
                    const alternate: PickerQuestionCategory = current === 'structured' ? 'multiple-choice' : 'structured';
                    return payload.questions.some((question) => questionCategory(question) === alternate) ? alternate : current;
                });
            }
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

    const selectTargetSection = (sectionKey: string) => {
        setTargetSection(sectionKey);
        setSelectedQuestionIds([]);
        const section = state.sections.find((item) => item.key === sectionKey);
        const sectionCategories = new Set(section?.questions.map(questionCategory) ?? []);
        if (sectionCategories.size === 1) {
            setPickerCategory(Array.from(sectionCategories)[0]);
        }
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
        if (!targetSection || selectedQuestions.length === 0 || questionCount + selectedQuestions.length > MAX_PAPER_QUESTIONS) return;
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
        router[method](url, assignment ? { ...state, assignmentId: assignment.id } : state, {
            preserveScroll: true,
            onError: (requestErrors) => setSaveError(Object.values(requestErrors)[0] ?? 'The paper could not be saved.'),
            onFinish: () => setSaving(false),
        });
    };

    const deletePaper = async () => {
        if (!paper) return;
        const confirmed = await confirm({
            title: 'Delete examination paper?',
            message: `Delete "${paper.title}"? This cannot be undone.`,
            confirmLabel: 'Delete paper',
            destructive: true,
        });
        if (!confirmed) return;
        setDeleting(true);
        router.delete(`/lecturer/exam-papers/${paper.id}`, {
            onSuccess: () => router.get('/lecturer/exam-papers'),
            onError: () => setDeleting(false),
            onFinish: () => setDeleting(false),
        });
    };

    const generatePaper = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!paper || generating) return;

        setGenerating(true);
        setGenerationError('');

        try {
            const response = await fetch(`/api/laravel/lecturer/exam-papers/${paper.id}/generate`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: new URLSearchParams({ _token: csrfToken }),
            });
            const result = await response.json() as {
                message?: string;
                previewUrl?: string;
                downloadUrl?: string;
            };

            if (!response.ok) {
                throw new Error(result.message ?? `PDF generation failed (${response.status}).`);
            }
            if (!result.previewUrl || !result.downloadUrl) {
                throw new Error('The PDF was generated, but the preview and download links were missing.');
            }

            const generated = {
                previewUrl: laravelProxyUrl(result.previewUrl),
                downloadUrl: laravelProxyUrl(result.downloadUrl),
            };
            setGeneratedPaper(generated);
            setPreviewDocument(generated);
        } catch (error) {
            setGenerationError(error instanceof Error ? error.message : 'PDF generation failed. Please try again.');
        } finally {
            setGenerating(false);
        }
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
        : questionCount > MAX_PAPER_QUESTIONS
            ? `Remove questions to reach the maximum of ${MAX_PAPER_QUESTIONS}`
        : dirty
            ? 'Save first'
        : emptySection
            ? `Add a question to "${emptySection.title || 'Untitled section'}" first`
            : questionCount === 0
                ? 'Add questions before downloading'
                : '';
    const title = `${course?.code ?? ''} ${state.details.examType}`.trim() || paper?.title || 'New examination paper';
    const headerStatus = generatedPaper || paper?.status === 'generated' ? 'generated' : paper?.status ?? 'draft';
    const latestPdf = generatedPaper ?? (
        paper?.latestPdfUrl && paper.latestPdfDownloadUrl
            ? {
                previewUrl: laravelProxyUrl(paper.latestPdfUrl),
                downloadUrl: laravelProxyUrl(paper.latestPdfDownloadUrl),
            }
            : null
    );
    const openReviewedPdf = () => {
        if (!review?.pdfUrl || !review.pdfDownloadUrl) return;

        setPreviewDocument({
            previewUrl: laravelProxyUrl(review.pdfUrl),
            downloadUrl: laravelProxyUrl(review.pdfDownloadUrl),
            annotations: review.annotations.flatMap((annotation) => (
                annotation.rects?.length
                    ? [{
                        page: annotation.page,
                        selectedText: annotation.selectedText,
                        color: annotation.color ?? 'yellow',
                        rects: annotation.rects,
                    }]
                    : []
            )),
            title: `Revision ${review.revisionNumber} PDF preview`,
        });
    };

    const paperActions = (className: string) => (
        <div className={className}>
            <Button type="button" variant="outline" disabled={saving || !dirty || !state.details.courseId || questionCount > MAX_PAPER_QUESTIONS} onClick={save}>
                {saving ? 'Saving…' : 'Save'}
            </Button>
            <form onSubmit={generatePaper}>
                <span className="group relative inline-flex">
                    <Button type="submit" disabled={!paper || dirty || generating || Boolean(emptySection) || questionCount === 0 || questionCount > MAX_PAPER_QUESTIONS} className="bg-primary !text-surface hover:bg-primary-hover">
                        {generating ? 'Generating…' : 'Generate PDF'}
                    </Button>
                    {downloadBlockedReason && <span className="pointer-events-none absolute right-0 top-full z-20 mt-1 hidden max-w-64 rounded bg-navy px-2 py-1 text-xs text-surface group-hover:block">{downloadBlockedReason}</span>}
                </span>
            </form>
        </div>
    );

    return (
        <main className="workspace-page no-card-lift min-h-dvh flex-1 bg-background text-ink">
            <LecturerNavigation />
            <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
                <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                        <Link
                            href="/lecturer/exam-papers"
                            aria-label="Back to exam papers"
                            title="Back"
                            className="mb-1 flex size-11 items-center justify-start text-muted-text transition-colors hover:text-primary sm:-ml-3 sm:size-7 sm:justify-center"
                        >
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5 sm:size-4">
                                <path d="m15 18-6-6 6-6M9 12h11" />
                            </svg>
                        </Link>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl font-semibold tracking-tight text-navy">{title}</h1>
                            {headerStatus !== 'generated' && (
                                <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${paperStatusBadgeClass(headerStatus)}`}>
                                    {headerStatus}
                                </span>
                            )}
                            {dirty && <span className="rounded-full bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning">Unsaved changes</span>}
                        </div>
                        {(state.details.semesterName || state.details.session) && (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                {state.details.semesterName && (
                                    <span className="inline-flex items-center rounded-md border border-primary/20 bg-primary-tint px-3 py-1.5 text-base font-semibold tracking-wide text-primary">
                                        {selectedSemesterLabel ?? state.details.semesterName}
                                    </span>
                                )}
                                {state.details.session && <span className="text-sm font-medium text-muted-text">Session {state.details.session}</span>}
                            </div>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {paperActions('hidden items-center gap-2 sm:flex')}
                        {latestPdf && (
                            <button
                                type="button"
                                onClick={() => latestPdf && setPreviewDocument(latestPdf)}
                                aria-label="Open latest PDF"
                                title="Open latest PDF"
                                className="inline-flex size-10 items-center justify-center text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                            >
                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                                    <path d="M6 2.75h8l4 4v14.5H6z" />
                                    <path d="M14 2.75v4h4" />
                                    <path d="M8.5 13h7M8.5 16h7" />
                                </svg>
                            </button>
                        )}
                        {paper && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-danger hover:bg-transparent hover:text-danger"
                                disabled={deleting}
                                onClick={deletePaper}
                                aria-label={deleting ? 'Deleting paper' : 'Delete paper'}
                                title="Delete paper"
                            >
                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                    <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6" />
                                </svg>
                            </Button>
                        )}
                    </div>
                </header>

                {flash?.success && <div className="mb-4 rounded-lg border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">{flash.success}</div>}
                {flash?.error && <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{flash.error}</div>}
                {assignment && (
                    <section className="mb-5 rounded-xl border border-primary/30 bg-primary-tint p-4" aria-label="Assignment instructions">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-primary">Assigned task</p>
                                <h2 className="mt-1 font-semibold text-ink">{assignment.title}</h2>
                                <p className="mt-1 text-sm text-muted-text">{assignment.courseCode} · {assignment.courseTitle} · {assignment.examType}{assignment.dueAt ? ` · Due ${assignment.dueAt}` : ''}</p>
                            </div>
                        </div>
                        <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-ink">{assignment.instructions}</p>
                    </section>
                )}
                {review && (
                    <details
                        id="review-notes"
                        open
                        className={`mb-5 scroll-mt-6 rounded-xl border p-4 shadow-[var(--surface-shadow)] sm:p-5 ${review.status === 'revision_requested' ? 'border-primary/40 bg-primary-tint' : 'border-border bg-surface'}`}
                    >
                        <summary className="flex cursor-pointer flex-wrap items-start justify-between gap-3">
                            <div>
                                <h2 id="review-notes-heading" className="text-lg font-semibold text-ink">Review from Moderator</h2>
                                <p className={`mt-1 text-sm capitalize ${review.status === 'revision_requested' ? 'font-semibold text-primary' : 'text-muted-text'}`}>
                                    {review.status.replace(/_/g, ' ')} · Revision {review.revisionNumber}
                                </p>
                            </div>
                        </summary>
                        {review.pdfUrl && review.pdfDownloadUrl && (
                            <Button type="button" variant="link" className="mt-4 h-auto p-0 text-sm font-semibold text-primary" onClick={openReviewedPdf}>
                                Preview reviewed PDF
                            </Button>
                        )}
                        {review.feedback && (
                            <div className="mt-4 rounded-lg border-l-2 border-primary bg-background px-4 py-3">
                                <p className="whitespace-pre-wrap break-words text-sm leading-6 text-ink">{review.feedback}</p>
                            </div>
                        )}
                        {review.annotations.length > 0 && (
                            <div className="mt-4 space-y-2" aria-label="PDF review comments">
                                <h3 className="text-sm font-semibold text-ink">PDF comments</h3>
                                {review.annotations.map((annotation, index) => (
                                    <article key={`${annotation.page}-${index}`} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-background px-3 py-3">
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-primary">Page {annotation.page}</p>
                                            <p className="mt-1 line-clamp-2 text-sm text-muted-text">“{annotation.selectedText}”</p>
                                            {annotation.comment && <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-ink">{annotation.comment}</p>}
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )}
                    </details>
                )}
                {saveError && <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{saveError}</div>}
                {generationError && <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{generationError}</div>}
                {Object.values(errors ?? {}).map((message, index) => <div key={`${index}-${message}`} className="mb-3 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{message}</div>)}

                <div className="space-y-5">
                        <section className="rounded-xl border border-border bg-surface p-4 shadow-[var(--surface-shadow)] sm:p-5">
                            <h2 className="text-base font-semibold text-ink">Paper details</h2>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                <Field label="Course" id="paper-course">
                                    <SelectField id="paper-course" className="h-10" value={state.details.courseId} required disabled={questionCount > 0 || Boolean(assignment)} onChange={(event) => updateDetails('courseId', event.target.value)}>
                                        <option value="">Select a course</option>
                                        {courses.map((item) => <option key={item.id} value={item.id}>{item.code} {item.title}</option>)}
                                    </SelectField>
                                    {(questionCount > 0 || assignment) && <p className="mt-1 text-xs text-muted-text">{assignment ? 'Course is fixed by this assignment.' : 'Course is locked after adding questions.'}</p>}
                                </Field>
                                <Field label="Template" id="paper-template">
                                    <SelectField id="paper-template" className="h-10" value={state.details.templateDefinitionId} onChange={(event) => updateDetails('templateDefinitionId', event.target.value)}>
                                        {templates.map((item) => <option key={item.id} value={item.id}>{item.name}{item.versionNumber ? ` · v${item.versionNumber}` : ''}{item.isCurrent ? ' · Current' : ' · Saved for this paper'}</option>)}
                                    </SelectField>
                                </Field>
                                <Field label="Exam type" id="exam-type"><Input id="exam-type" className="h-10" value={state.details.examType} disabled={Boolean(assignment)} onChange={(event) => updateDetails('examType', event.target.value)} /></Field>
                                <Field label="Session" id="session">
                                    <Input
                                        id="session"
                                        className="h-10"
                                        value={state.details.session}
                                        onChange={(event) => {
                                            const session = event.target.value;
                                            setState((current) => ({
                                                ...current,
                                                details: {
                                                    ...current.details,
                                                    session,
                                                    semesterName: semesterForExamDate(session, current.details.date) ?? '',
                                                },
                                            }));
                                        }}
                                    />
                                </Field>
                                <Field label="Semester" id="semester">
                                    <SelectField
                                        id="semester"
                                        className="h-10"
                                        value={state.details.semesterName}
                                        disabled={semesterOptions.length === 0}
                                        onChange={(event) => updateDetails('semesterName', event.target.value)}
                                    >
                                        <option value="">{semesterOptions.length ? 'Select semester' : 'Enter an academic session first'}</option>
                                        {semesterOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                                        {state.details.semesterName && !semesterOptions.some((option) => option.value === state.details.semesterName) && (
                                            <option value={state.details.semesterName}>Existing value: {state.details.semesterName}</option>
                                        )}
                                    </SelectField>
                                </Field>
                                <Field label="Venue" id="venue"><Input id="venue" className="h-10" value={state.details.venue} onChange={(event) => updateDetails('venue', event.target.value)} /></Field>
                                <Field label="Date" id="exam-date">
                                    <Input
                                        id="exam-date"
                                        type="date"
                                        className="h-10"
                                        value={state.details.date}
                                        onChange={(event) => {
                                            const date = event.target.value;
                                            const semester = semesterForExamDate(state.details.session, date);
                                            setState((current) => ({
                                                ...current,
                                                details: {
                                                    ...current.details,
                                                    date,
                                                    ...(semester ? { semesterName: semester } : {}),
                                                },
                                            }));
                                        }}
                                    />
                                </Field>
                                <Field label="Start time" id="start-time"><Input id="start-time" type="time" className="h-10" value={state.details.startTime} onChange={(event) => updateDetails('startTime', event.target.value)} /></Field>
                                <Field label="Duration (minutes)" id="duration"><Input id="duration" type="number" min={1} max={1440} className="h-10" value={state.details.durationMinutes} onChange={(event) => updateDetails('durationMinutes', event.target.value)} /></Field>
                            </div>
                            <label className="mt-3 inline-flex items-center gap-2 text-sm text-ink">
                                <input type="checkbox" checked={state.details.answerInSpace} onChange={(event) => updateDetails('answerInSpace', event.target.checked)} className="size-4 rounded border-border text-primary focus:ring-primary" />
                                Answer in space provided
                            </label>
                        </section>
                </div>

                <div className="mt-5 flex flex-col gap-5">
                    <aside id="question-bank-picker" className="order-1 scroll-mt-24 min-w-0 rounded-xl border border-border bg-surface p-4 shadow-[var(--surface-shadow)] sm:p-5">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h2 className="text-base font-semibold text-ink">Add from Question Bank</h2>
                                <p className="mt-1 text-xs text-muted-text">Choose questions for the selected section.</p>
                            </div>
                            <span className="shrink-0 rounded-full bg-background px-2.5 py-1 text-xs font-semibold text-ink">
                                {visibleQuestions.length} shown
                            </span>
                        </div>
                        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(12rem,0.8fr)_minmax(0,2fr)]">
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                                <div>
                                    <label className="block text-xs font-medium text-ink" htmlFor="picker-section">Add checked questions to</label>
                                    <SelectField id="picker-section" className="mt-1 h-10" value={targetSection} onChange={(event) => selectTargetSection(event.target.value)}>
                                        {state.sections.map((section, index) => (
                                            <option key={section.key} value={section.key}>Section {String.fromCharCode(65 + index)}</option>
                                        ))}
                                    </SelectField>
                                </div>
                                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Question type">
                                    <button
                                        type="button"
                                        aria-pressed={pickerCategory === 'multiple-choice'}
                                        disabled={Array.from(targetSectionCategories).some((category) => category !== 'multiple-choice')}
                                        onClick={() => {
                                            setSelectedQuestionIds([]);
                                            setPickerCategory('multiple-choice');
                                        }}
                                        className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${pickerCategory === 'multiple-choice' ? 'border-primary bg-primary-tint text-primary' : 'border-border bg-surface text-muted-text hover:bg-background'}`}
                                    >
                                        Multiple Choice ({categoryCounts['multiple-choice']})
                                    </button>
                                    <button
                                        type="button"
                                        aria-pressed={pickerCategory === 'structured'}
                                        disabled={Array.from(targetSectionCategories).some((category) => category !== 'structured')}
                                        onClick={() => {
                                            setSelectedQuestionIds([]);
                                            setPickerCategory('structured');
                                        }}
                                        className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${pickerCategory === 'structured' ? 'border-primary bg-primary-tint text-primary' : 'border-border bg-surface text-muted-text hover:bg-background'}`}
                                    >
                                        Structured ({categoryCounts.structured})
                                    </button>
                                </div>
                                {targetSectionCategories.size > 1 && (
                                    <p className="text-xs leading-5 text-warning sm:col-span-2 lg:col-span-1" role="status">
                                        This section already contains both question types. Choose an empty section to keep formats separate.
                                    </p>
                                )}
                            </div>
                            <div className="min-w-0">
                                <label className="block text-xs font-medium text-ink" htmlFor="picker-search">Search</label>
                                <Input id="picker-search" className="mt-1 h-10" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search question text" />
                                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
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
                            </div>
                        </div>
                        {pickerError && <p className="mt-3 text-sm text-danger" role="alert">{pickerError}</p>}
                        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {visibleQuestions.length > 0 && (
                                <label className={`col-span-full flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-medium text-ink ${selectAllDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
                                    <input
                                        type="checkbox"
                                        checked={allVisibleSelected}
                                        disabled={selectAllDisabled}
                                        onChange={(event) => {
                                            const checked = event.target.checked;
                                            const visibleIds = Array.from(selectableVisibleIds);
                                            setSelectedQuestionIds((current) => {
                                                if (!checked) return current.filter((questionId) => !selectableVisibleIds.has(questionId));
                                                const selectedOutsideView = current.filter((questionId) => !selectableVisibleIds.has(questionId));
                                                const selectedInView = current.filter((questionId) => selectableVisibleIds.has(questionId));
                                                const remainingSlots = Math.max(0, MAX_PAPER_QUESTIONS - questionCount - selectedOutsideView.length);
                                                const nextInView = [...new Set([...selectedInView, ...visibleIds])].slice(0, remainingSlots);
                                                return [...selectedOutsideView, ...nextInView];
                                            });
                                        }}
                                        aria-label={`Select all ${pickerCategory === 'multiple-choice' ? 'Multiple Choice' : 'Structured'} questions shown`}
                                        className="size-4 shrink-0 rounded border-border text-primary focus:ring-primary"
                                    />
                                    Select all
                                </label>
                            )}
                            {pageQuestions.map((question) => {
                                const alreadyAdded = addedIds.has(question.questionId);
                                const selected = selectedQuestionIds.includes(question.questionId);
                                return (
                                    <article key={question.questionId} className={`rounded-xl border p-3 transition-colors ${alreadyAdded ? 'border-border bg-background/70' : selected ? 'border-primary bg-primary-tint/30 ring-1 ring-primary/20' : 'border-border bg-surface'}`}>
                                        <label className={`flex h-full gap-3 ${alreadyAdded || !targetSection || (questionCount + selectedQuestionIds.length >= MAX_PAPER_QUESTIONS && !selected) ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                                            <input
                                                type="checkbox"
                                                checked={!alreadyAdded && selected}
                                                disabled={alreadyAdded || !targetSection || targetSectionHasOtherType || (questionCount + selectedQuestionIds.length >= MAX_PAPER_QUESTIONS && !selected)}
                                                onChange={(event) => setSelectedQuestionIds((current) => event.target.checked
                                                    ? [...current, question.questionId]
                                                    : current.filter((questionId) => questionId !== question.questionId))}
                                                aria-label={`Add question: ${previewText(question.promptHtml).slice(0, 100)}`}
                                                className="mt-1 size-4 shrink-0 rounded border-border text-primary focus:ring-primary"
                                            />
                                            <span className="flex min-w-0 flex-1 flex-col">
                                                <span className="flex flex-wrap items-start justify-end gap-2">
                                                    <span className="flex flex-wrap items-center gap-1.5">
                                                        {alreadyAdded && <span className="rounded-full bg-primary-tint px-2.5 py-1 text-[11px] font-semibold leading-4 text-primary">In paper</span>}
                                                        <span className="rounded-full bg-background px-2.5 py-1 text-[11px] font-semibold leading-4 text-ink">{formatMarks(question.marks)} marks</span>
                                                    </span>
                                                </span>
                                                <span className="mt-2 line-clamp-2 min-h-10 text-[13px] font-medium leading-5 text-ink" title={previewText(question.promptHtml)}>{previewText(question.promptHtml)}</span>
                                                <span className="mt-2 flex flex-wrap gap-1 border-t border-border pt-2">
                                                    {question.questionTypeLabel && <span className="rounded-md bg-primary-tint px-2 py-1 text-[11px] font-semibold text-primary">{question.questionTypeLabel}</span>}
                                                    {question.partCount > 0 && <span className="rounded-md bg-surface px-2 py-1 text-[11px] text-muted-text">{question.partCount} parts</span>}
                                                    {question.level && <span className="rounded-md bg-surface px-2 py-1 text-[11px] text-muted-text">{question.level}</span>}
                                                    {question.topicNames.map((name) => <span key={`topic-${name}`} className="rounded-md bg-surface px-2 py-1 text-[11px] text-muted-text">{name}</span>)}
                                                    {question.cloCodes.map((code) => <span key={`clo-${code}`} className="rounded-md bg-primary-tint/70 px-2 py-1 text-[11px] font-medium text-primary">{code}</span>)}
                                                </span>
                                                {!targetSection && <span className="mt-3 text-xs text-danger">Add a section before selecting questions.</span>}
                                                {!alreadyAdded && questionCount + selectedQuestionIds.length >= MAX_PAPER_QUESTIONS && <span className="mt-3 text-xs text-muted-text">Maximum of {MAX_PAPER_QUESTIONS} questions reached.</span>}
                                            </span>
                                        </label>
                                    </article>
                                );
                            })}
                            {visibleQuestions.length > 0 && (
                                <nav className="col-span-full flex flex-col gap-3 rounded-lg border border-border bg-background px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between" aria-label="Question bank pages">
                                    <span className="text-center text-xs text-muted-text sm:text-left">
                                        Showing {currentQuestionPage * QUESTION_PAGE_SIZE + 1}–{Math.min((currentQuestionPage + 1) * QUESTION_PAGE_SIZE, visibleQuestions.length)} of {visibleQuestions.length} questions
                                    </span>
                                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:flex">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-9 w-full justify-center px-2 text-xs sm:w-20"
                                            disabled={currentQuestionPage === 0}
                                            onClick={() => setQuestionPage((page) => Math.max(0, page - 1))}
                                        >
                                            Previous
                                        </Button>
                                        <span className="min-w-[4.5rem] text-center text-xs font-medium text-ink">
                                            Page {currentQuestionPage + 1} of {questionPageCount}
                                        </span>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-9 w-full justify-center px-2 text-xs sm:w-20"
                                            disabled={currentQuestionPage >= questionPageCount - 1}
                                            onClick={() => setQuestionPage((page) => Math.min(questionPageCount - 1, page + 1))}
                                        >
                                            Next
                                        </Button>
                                    </div>
                                </nav>
                            )}
                            {loadingQuestions && <p className="col-span-full py-5 text-center text-sm text-muted-text">Loading questions for this course…</p>}
                            {!pickerError && !loadingQuestions && visibleQuestions.length === 0 && (
                                <div className="col-span-full py-5 text-center text-sm text-muted-text">
                                    <p>{hasPickerFilters
                                        ? 'No questions match these filters.'
                                        : categoryCounts[pickerCategory] === 0 && categoryCounts[pickerCategory === 'structured' ? 'multiple-choice' : 'structured'] > 0
                                            ? `No ${pickerCategory === 'structured' ? 'Structured' : 'Multiple Choice'} questions are available. Switch to ${pickerCategory === 'structured' ? 'Multiple Choice' : 'Structured'} to see the ${categoryCounts[pickerCategory === 'structured' ? 'multiple-choice' : 'structured']} available questions.`
                                            : 'No readable questions are available for this course. Choose another course or write a new question.'}</p>
                                    {hasPickerFilters && (
                                        <Button type="button" variant="outline" size="sm" className="mt-2 h-8" onClick={() => {
                                            setSearch('');
                                            setTopic('');
                                            setLevel('');
                                            setClo('');
                                        }}>
                                            Clear filters
                                        </Button>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                            <span className="text-xs text-muted-text">{selectedQuestionIds.length} selected</span>
                            <Button
                                type="button"
                                disabled={!targetSection || targetSectionHasOtherType || selectedQuestionIds.length === 0 || questionCount + selectedQuestionIds.length > MAX_PAPER_QUESTIONS}
                                onClick={addSelectedQuestions}
                            >
                                Add to {targetSectionLabel}
                            </Button>
                        </div>
                    </aside>

                    <section className="order-2 min-w-0 rounded-xl border border-border bg-surface p-4 shadow-[var(--surface-shadow)] sm:p-5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="text-base font-semibold text-ink">Paper structure</h2>
                                <Button type="button" variant="outline" size="sm" disabled={state.sections.length >= 6} onClick={addSection}>Add section</Button>
                            </div>
                            <div className="mt-4 space-y-5">
                                {state.sections.map((section) => {
                                    const subtotal = section.questions.reduce((sum, question) => sum + question.marks, 0);
                                    return (
                                        <div key={section.key} className="rounded-lg border border-border p-3 sm:p-4">
                                            <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
                                                <Field label="Section title" id={`section-title-${section.key}`}><Input id={`section-title-${section.key}`} className="h-10 uppercase" value={section.title.toLocaleUpperCase()} onChange={(event) => updateSection(section.key, { title: event.target.value.toLocaleUpperCase() })} /></Field>
                                                <Field label="Instruction" id={`section-instruction-${section.key}`}><Input id={`section-instruction-${section.key}`} className="h-10" value={section.instructions} onChange={(event) => updateSection(section.key, { instructions: event.target.value })} /></Field>
                                                <div className="flex items-center justify-between gap-2 sm:col-span-2">
                                                    <span className="whitespace-nowrap rounded-full bg-primary-tint px-2.5 py-1 text-xs font-semibold text-primary">{formatMarks(subtotal)} marks</span>
                                                    <div className="flex items-center gap-2">
                                                        {state.sections.length > 1 && <Button type="button" variant="ghost" size="icon" className="size-8 rounded-md text-danger hover:bg-danger-bg hover:text-danger" aria-label={`Remove ${section.title || 'Untitled section'}`} title="Remove section" onClick={async () => {
                                                            const confirmed = await confirm({
                                                                title: 'Remove section?',
                                                                message: `Remove "${section.title || 'Untitled section'}" and its questions?`,
                                                                confirmLabel: 'Remove section',
                                                                destructive: true,
                                                            });
                                                            if (!confirmed) return;
                                                            setState((current) => ({ ...current, sections: current.sections.filter((item) => item.key !== section.key) }));
                                                        }}>
                                                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                                <path d="M3 6h18" />
                                                                <path d="M8 6V4h8v2" />
                                                                <path d="m19 6-1 14H6L5 6" />
                                                                <path d="M10 11v5M14 11v5" />
                                                            </svg>
                                                        </Button>}
                                                    </div>
                                                </div>
                                            </div>
                                            <ol className="mt-3 divide-y divide-border">
                                                {section.questions.map((question, questionIndex) => (
                                                    <li key={question.questionId} className="grid gap-2 py-3 sm:grid-cols-[1.5rem_minmax(0,1fr)_auto_auto] sm:items-start">
                                                        <span className="pt-0.5 text-sm font-semibold text-ink">{questionIndex + 1}.</span>
                                                        <div className="min-w-0">
                                                            <p className="line-clamp-2 text-sm leading-5 text-ink">{previewText(question.promptHtml)}</p>
                                                            <p className="mt-1 text-xs text-muted-text">{question.partCount > 0 ? `${question.partCount} parts, a to ${String.fromCharCode(96 + question.partCount)}` : `Answer space ${formatMarks(answerSpace(question))} cm`}</p>
                                                        </div>
                                                        <span className="whitespace-nowrap text-sm font-semibold text-ink">{formatMarks(question.marks)} marks</span>
                                                        <div className="flex items-center gap-1">
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="icon"
                                                                className="size-8 rounded-md"
                                                                disabled={questionIndex === 0}
                                                                onClick={() => moveQuestion(section.key, questionIndex, -1)}
                                                                aria-label={`Move question ${questionIndex + 1} up`}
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
                                                                aria-label={`Move question ${questionIndex + 1} down`}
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
                                                                className="size-8 rounded-md text-danger hover:bg-danger-bg hover:text-danger"
                                                                onClick={() => updateSection(section.key, { questions: section.questions.filter((item) => item.questionId !== question.questionId) })}
                                                                aria-label={`Remove question ${questionIndex + 1}`}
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
                                            {section.questions.length === 0 && <p className="py-3 text-sm text-muted-text">No questions in this section yet.</p>}
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background px-3 py-2.5 text-sm text-ink">
                                <span className={questionCount > MAX_PAPER_QUESTIONS ? 'font-semibold text-danger' : ''}>
                                    {questionCount} / {MAX_PAPER_QUESTIONS} questions
                                </span>
                                <strong className="text-ink">Total {formatMarks(totalMarks)} marks</strong>
                            </div>
                    </section>

                        {paperActions('order-3 flex justify-end gap-2 sm:hidden')}
                    </div>
            </div>

            {generating && (
                <div className="fixed inset-0 z-[80] grid place-items-center bg-navy/45 p-4" role="status" aria-live="polite">
                    <div className="flex w-full max-w-sm items-center gap-4 rounded-2xl bg-surface p-6 shadow-[var(--surface-shadow)]">
                        <span className="size-6 animate-spin rounded-full border-2 border-border border-t-blue-800" aria-hidden="true" />
                        <div>
                            <p className="font-semibold text-ink">Generating examination paper</p>
                            <p className="mt-1 text-sm text-muted-text">Please wait while your PDF is prepared.</p>
                        </div>
                    </div>
                </div>
            )}

            {previewDocument && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center bg-navy/55 p-3 sm:p-6" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setPreviewDocument(null);
                }}>
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="generated-paper-title"
                        className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-surface shadow-[var(--surface-shadow)]"
                    >
                        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
                            <div>
                                <h2 id="generated-paper-title" className="font-semibold text-ink">{previewDocument.title ?? 'Examination paper preview'}</h2>
                                <p className="text-sm text-muted-text">
                                    {!previewDocument.title && state.details.semesterName && (
                                        <span className="mr-2 inline-flex items-center rounded-md border border-primary/20 bg-primary-tint px-2.5 py-1 text-sm font-semibold tracking-wide text-primary">
                                            {selectedSemesterLabel ?? state.details.semesterName}
                                        </span>
                                    )}
                                    {!previewDocument.title && state.details.session && <span className="font-medium text-ink">Session {state.details.session}</span>}
                                    {!previewDocument.title && (state.details.semesterName || state.details.session) ? ' · ' : ''}
                                    Review the PDF, or download it to your device.
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <a
                                    href={previewDocument.downloadUrl}
                                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-surface hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                >
                                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                        <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3" />
                                    </svg>
                                    Download PDF
                                </a>
                                <Button type="button" variant="ghost" size="icon" aria-label="Close PDF preview" onClick={() => setPreviewDocument(null)}>
                                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-5">
                                        <path d="m6 6 12 12M18 6 6 18" />
                                    </svg>
                                </Button>
                            </div>
                        </header>
                        <div className="min-h-0 flex-1 overflow-hidden p-3 sm:p-5">
                            <PdfReviewViewer
                                url={previewDocument.previewUrl}
                                annotations={previewDocument.annotations ?? []}
                                onTextSelected={() => undefined}
                                onRemoveAnnotation={() => undefined}
                                onUndo={() => undefined}
                                mode="preview"
                            />
                        </div>
                    </section>
                </div>
            )}
            {dialog}
        </main>
    );
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
    return <div className="min-w-0"><label htmlFor={id} className="text-xs font-medium text-ink">{label}</label><div className="mt-1">{children}</div></div>;
}
