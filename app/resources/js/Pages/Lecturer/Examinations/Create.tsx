import { Link, useForm, usePage } from '@inertiajs/react';
import { lazy, Suspense, useRef, useState, type DragEvent, type FormEvent } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { Button as SharedButton, type ButtonProps } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/ui/select-field';
import { formatMarks } from '@/lib/formatMarks';
import { cn } from '@/lib/utils';

function Button(props: ButtonProps) {
    return <SharedButton {...props} className={cn(props.className, 'hover:translate-y-0 active:translate-y-0')} />;
}

interface CourseOption {
    id: number;
    department_id: number | null;
    code: string;
    title: string;
    topics: { id: number; name: string }[];
    clos: { id: number; code: string; description: string }[];
}

interface DepartmentOption {
    id: number;
    code: string;
    name: string;
}

interface QuestionTypeOption {
    key: 'multiple_choice' | 'essay';
    id: number;
    name: string;
}

interface QuestionOption {
    id: string;
    text: string;
}

interface QuestionPartDraft {
    id: string;
    text: string;
    marks: string;
    suggested_answer: string;
    answer_space_cm: string;
}

interface QuestionDraft {
    id: string;
    type: QuestionTypeOption['key'] | '';
    prompt_text: string;
    suggested_answer: string;
    default_marks: string;
    clo_id: string;
    topic_id: string;
    difficulty_level: string;
    options: QuestionOption[];
    parts: QuestionPartDraft[];
    correct_option: number | null;
    image_files: Record<string, File>;
}

type PaperBlock =
    { id: string; type: 'question'; questionId: string };

interface PaperForm {
    department_id: string;
    course_id: string;
    questions: QuestionDraft[];
    content_blocks: PaperBlock[];
}

interface PageProps {
    [key: string]: unknown;
    departments: DepartmentOption[];
    courses: CourseOption[];
    questionTypes: QuestionTypeOption[];
    question?: {
        id: number;
        course_id: number;
        type: QuestionDraft['type'];
        prompt_text: string;
        suggested_answer: string;
        default_marks: string;
        difficulty_level: string;
        clo_id: string;
        topic_id: string;
        options: { text: string; is_correct: boolean }[];
        parts: { text: string; marks: string; suggested_answer: string; answer_space_cm: string }[];
    };
}

const QuestionRichTextEditor = lazy(() => import('@/components/lecturer/QuestionRichTextEditor'));
const initialOptions = (): QuestionOption[] => [{ id: 'option-1', text: '' }];

function newQuestion(type: QuestionDraft['type']): QuestionDraft {
    return {
        id: 'question-1',
        type,
        prompt_text: '',
        suggested_answer: '',
        default_marks: '5',
        clo_id: '',
        topic_id: '',
        difficulty_level: '',
        options: type === 'multiple_choice' ? initialOptions() : [],
        parts: [],
        correct_option: null,
        image_files: {},
    };
}

function fieldError(errors: Record<string, string>, path: string): string | undefined {
    return errors[path];
}

function DragHandle({ onDragStart }: { onDragStart: (event: DragEvent<HTMLButtonElement>) => void }) {
    return (
        <button
            type="button"
            draggable
            onDragStart={onDragStart}
            aria-label="Drag to reorder block"
            title="Drag to reorder"
            className="cursor-grab touch-none rounded-md p-2 text-muted-text hover:bg-background active:cursor-grabbing"
        >
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="size-4">
                <circle cx="3" cy="4" r="1" />
                <circle cx="8" cy="4" r="1" />
                <circle cx="13" cy="4" r="1" />
                <circle cx="3" cy="12" r="1" />
                <circle cx="8" cy="12" r="1" />
                <circle cx="13" cy="12" r="1" />
            </svg>
        </button>
    );
}

function TrashIcon() {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
            <path d="M3 6h18" />
            <path d="M8 6V4h8v2" />
            <path d="m19 6-1 14H6L5 6" />
            <path d="M10 11v5M14 11v5" />
        </svg>
    );
}

export default function Create() {
    const { departments, courses, questionTypes, question: editingQuestion } = usePage<PageProps>().props;
    const supportedType = questionTypes.some((type) => type.key === 'essay')
        ? 'essay'
        : questionTypes[0]?.key ?? '';
    const editCourse = courses.find((course) => course.id === editingQuestion?.course_id);
    const editingOptions = editingQuestion?.options ?? [];
    const { data, setData, post, transform, processing, errors } = useForm<PaperForm>({
        department_id: editCourse?.department_id === null
            ? 'unassigned'
            : editCourse?.department_id ? String(editCourse.department_id) : '',
        course_id: editingQuestion ? String(editingQuestion.course_id) : '',
        questions: [editingQuestion ? {
            id: String(editingQuestion.id),
            type: editingQuestion.type,
            prompt_text: editingQuestion.prompt_text,
            suggested_answer: editingQuestion.suggested_answer,
            default_marks: formatMarks(editingQuestion.default_marks),
            clo_id: editingQuestion.clo_id,
            topic_id: editingQuestion.topic_id,
            difficulty_level: editingQuestion.difficulty_level,
            options: editingOptions.map((option, index) => ({ id: `option-${index + 1}`, text: option.text })),
            parts: (editingQuestion.parts ?? []).map((part, index) => ({
                id: `part-${index + 1}`,
                text: part.text,
                marks: part.marks,
                suggested_answer: part.suggested_answer,
                answer_space_cm: part.answer_space_cm,
            })),
            correct_option: editingOptions.findIndex((option) => option.is_correct) >= 0
                ? editingOptions.findIndex((option) => option.is_correct)
                : null,
            image_files: {},
        } : newQuestion(supportedType)],
        content_blocks: [{ id: 'question-block-1', type: 'question', questionId: editingQuestion ? String(editingQuestion.id) : 'question-1' }],
    });
    const [confirmingSave, setConfirmingSave] = useState(false);
    const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
    const submissionInFlight = useRef(false);
    const selectedCourse = courses.find((course) => String(course.id) === data.course_id);
    const departmentOptions = [
        ...departments.map((department) => ({ id: String(department.id), name: department.name })),
        ...(courses.some((course) => course.department_id === null)
            ? [{ id: 'unassigned', name: 'School of Computing' }]
            : []),
    ];
    const departmentCourses = data.department_id
        ? courses.filter((course) => (
            data.department_id === 'unassigned'
                ? course.department_id === null
                : String(course.department_id) === data.department_id
        ))
        : [];
    const errorMap = errors as Record<string, string>;
    const totalMarks = data.questions.reduce((total, question) => total + (Number(question.default_marks) || 0), 0);

    const questionNumberAt = (targetIndex: number) => {
        return data.content_blocks
            .slice(0, targetIndex + 1)
            .filter((block) => block.type === 'question').length;
    };

    const updateQuestion = (id: string, update: (question: QuestionDraft) => QuestionDraft) => {
        setData('questions', data.questions.map((question) => question.id === id ? update(question) : question));
    };

    const updateParts = (id: string, parts: QuestionPartDraft[]) => {
        const total = parts.reduce((sum, part) => sum + (Number(part.marks) || 0), 0);
        updateQuestion(id, (question) => ({
            ...question,
            parts,
            ...(parts.length ? { default_marks: total.toFixed(2) } : {}),
        }));
    };

    const changeQuestionType = (id: string, type: QuestionDraft['type']) => {
        updateQuestion(id, (item) => ({
            ...item,
            type,
            options: type === 'multiple_choice' && item.options.length === 0 ? initialOptions() : item.options,
        }));
    };

    const addQuestion = () => {
        const question = { ...newQuestion(supportedType), id: `question-${crypto.randomUUID()}` };
        setData((current) => ({
            ...current,
            questions: [...current.questions, question],
            content_blocks: [
                ...current.content_blocks,
                { id: `block-${crypto.randomUUID()}`, type: 'question', questionId: question.id },
            ],
        }));
    };

    const moveBlock = (sourceId: string, targetId: string) => {
        if (sourceId === targetId) return;
        setData((current) => {
            const blocks = [...current.content_blocks];
            const sourceIndex = blocks.findIndex((block) => block.id === sourceId);
            const targetIndex = blocks.findIndex((block) => block.id === targetId);
            if (sourceIndex < 0 || targetIndex < 0) return current;
            const [block] = blocks.splice(sourceIndex, 1);
            blocks.splice(targetIndex, 0, block);

            return {
                ...current,
                content_blocks: blocks,
                questions: blocks
                    .filter((item): item is Extract<PaperBlock, { type: 'question' }> => item.type === 'question')
                    .map((item) => current.questions.find((question) => question.id === item.questionId))
                    .filter((question): question is QuestionDraft => Boolean(question)),
            };
        });
    };

    const removeBlock = (blockId: string) => {
        setData((current) => {
            const questionBlock = current.content_blocks.find((item) => item.id === blockId);
            if (!questionBlock) return current;

            return {
                ...current,
                content_blocks: current.content_blocks.filter((item) => item.id !== blockId),
                questions: current.questions.filter((question) => question.id !== questionBlock.questionId),
            };
        });
    };

    const requestSave = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setConfirmingSave(true);
    };

    const confirmSave = () => {
        if (processing || submissionInFlight.current) return;
        submissionInFlight.current = true;
        setConfirmingSave(false);

        transform((form) => {
            const orderedQuestionBlocks = form.content_blocks.filter(
                (block): block is Extract<PaperBlock, { type: 'question' }> => block.type === 'question',
            );
            const orderedQuestions = orderedQuestionBlocks
                .map((block) => form.questions.find((question) => question.id === block.questionId))
                .filter((question): question is QuestionDraft => Boolean(question));
            return ({
            ...form,
            ...(editingQuestion ? { _method: 'put' } : {}),
            questions: orderedQuestions.map((question) => {
                const document = new DOMParser().parseFromString(question.prompt_text, 'text/html');
                const imageFiles: Record<string, File> = {};
                document.querySelectorAll('img[data-eqms-token]').forEach((image) => {
                    const token = image.getAttribute('data-eqms-token');
                    const file = token ? question.image_files[token] : undefined;
                    if (!token || !file) {
                        image.remove();
                        return;
                    }
                    image.setAttribute('src', `eqms-image:${token}`);
                    image.removeAttribute('data-eqms-token');
                    imageFiles[token] = file;
                });

                return {
                    ...question,
                    prompt_text: document.body.innerHTML,
                    options: question.options.map((option) => option.text),
                    image_files: imageFiles,
                };
            }),
        });
        });
        const submitOptions = {
            onError: () => setConfirmingSave(false),
            onFinish: () => {
                submissionInFlight.current = false;
            },
        };
        if (editingQuestion) {
            post(`/lecturer/questions/${editingQuestion.id}/draft`, submitOptions);
        } else {
            post('/lecturer/questions/drafts', submitOptions);
        }
    };

    return (
        <main className="workspace-page no-card-lift min-w-0 flex-1 bg-background text-ink">
            <LecturerNavigation />
            <div className="mx-auto w-full max-w-4xl px-4 py-7 pb-12 sm:px-6 sm:py-9 sm:pb-16">
                <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Lecturer workspace</p>
                        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
                            {editingQuestion ? 'Edit question' : 'Write a question'}
                        </h1>
                    </div>
                </header>

                <form onSubmit={requestSave} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_4.5rem]">
                    <div className="min-w-0 space-y-4">
                    <section aria-label="Question course selection" className="grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-4 shadow-[var(--surface-shadow)] sm:grid-cols-[3fr_7fr] sm:gap-4 sm:p-5">
                        <div className="min-w-0">
                            <Label htmlFor="department-select">Department</Label>
                            <SelectField
                                id="department-select"
                                containerClassName="mt-1.5"
                                required
                                value={data.department_id}
                                onChange={(event) => setData((current) => ({
                                    ...current,
                                    department_id: event.target.value,
                                    course_id: '',
                                    questions: current.questions.map((question) => ({ ...question, clo_id: '', topic_id: '' })),
                                }))}
                                aria-invalid={Boolean(errors.department_id)}
                            >
                                <option value="">Select department</option>
                                {departmentOptions.map((department) => (
                                    <option key={department.id} value={department.id}>{department.name}</option>
                                ))}
                            </SelectField>
                            {errors.department_id && <p className="mt-1.5 text-sm text-danger" role="alert">{errors.department_id}</p>}
                        </div>
                        <div className="min-w-0">
                            <Label htmlFor="paper-course">Course</Label>
                            <SelectField
                                id="paper-course"
                                containerClassName="mt-1.5"
                                required
                                disabled={!data.department_id || departmentCourses.length === 0}
                                value={data.course_id}
                                onChange={(event) => setData((current) => ({
                                    ...current,
                                    course_id: event.target.value,
                                    questions: current.questions.map((question) => ({ ...question, clo_id: '', topic_id: '' })),
                                }))}
                                aria-invalid={Boolean(errors.course_id)}
                            >
                                <option value="">{data.department_id ? 'Select a course' : 'Select a department first'}</option>
                                {departmentCourses.map((course) => (
                                    <option key={course.id} value={course.id}>{course.code} - {course.title}</option>
                                ))}
                            </SelectField>
                            {errors.course_id && <p className="mt-1.5 text-sm text-danger" role="alert">{errors.course_id}</p>}
                        </div>
                        {courses.length === 0 && (
                            <p className="sm:col-span-2 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning" role="status">
                                No courses are available. Ask an administrator to add a course before creating questions.
                            </p>
                        )}
                    </section>

                    <div className="space-y-4">
                        {data.content_blocks.map((block, blockIndex) => {
                            const dragProps = {
                                onDragOver: (event: DragEvent<HTMLElement>) => {
                                    event.preventDefault();
                                    event.dataTransfer.dropEffect = 'move';
                                },
                                onDrop: (event: DragEvent<HTMLElement>) => {
                                    event.preventDefault();
                                    const sourceId = draggedBlockId ?? event.dataTransfer.getData('text/plain');
                                    if (sourceId) moveBlock(sourceId, block.id);
                                    setDraggedBlockId(null);
                                },
                                onDragEnd: () => setDraggedBlockId(null),
                            };

                            const index = data.content_blocks
                                .slice(0, blockIndex)
                                .filter((item) => item.type === 'question').length;
                            const questionNumber = questionNumberAt(blockIndex);
                            const question = data.questions.find((item) => item.id === block.questionId);
                            if (!question) return null;

                            const promptError = fieldError(errorMap, `questions.${index}.prompt_text`);
                            const optionsError = fieldError(errorMap, `questions.${index}.options`);
                            const correctError = fieldError(errorMap, `questions.${index}.correct_option`);
                            const marksError = fieldError(errorMap, `questions.${index}.default_marks`);
                            const typeError = fieldError(errorMap, `questions.${index}.type`);
                            const suggestedAnswerError = fieldError(errorMap, `questions.${index}.suggested_answer`);

                            return (
                                <section
                                    key={block.id}
                                    {...dragProps}
                                    aria-labelledby={`${question.id}-heading`}
                                    className={`relative min-w-0 rounded-xl border border-border bg-surface px-5 pb-5 pt-10 shadow-[var(--surface-shadow)] sm:px-6 sm:pb-6 ${draggedBlockId === block.id ? 'opacity-60' : ''}`}
                                >
                                    <div className="absolute left-1/2 top-1 -translate-x-1/2">
                                        <DragHandle
                                            onDragStart={(event) => {
                                                setDraggedBlockId(block.id);
                                                event.dataTransfer.effectAllowed = 'move';
                                                event.dataTransfer.setData('text/plain', block.id);
                                            }}
                                        />
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled={data.questions.length === 1}
                                        onClick={() => removeBlock(block.id)}
                                        aria-label={`Remove question ${questionNumber}`}
                                        title={`Remove question ${questionNumber}`}
                                        className="absolute right-3 top-2 text-muted-text hover:bg-danger-bg hover:text-danger"
                                    >
                                        <TrashIcon />
                                    </Button>
                                    <h2 id={`${question.id}-heading`} className="mb-5 text-lg font-semibold text-ink">
                                        Question {questionNumber}
                                    </h2>
                                    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-[1.1fr_0.65fr_0.75fr_1.2fr_0.85fr]">
                                        <div className="min-w-0">
                                            <Label htmlFor={`${question.id}-type`}>Question type</Label>
                                            <SelectField
                                                id={`${question.id}-type`}
                                                containerClassName="mt-1.5"
                                                className="h-10 px-2.5 pr-8 text-xs"
                                                required
                                                value={question.type}
                                                onChange={(event) => changeQuestionType(question.id, event.target.value as QuestionDraft['type'])}
                                                aria-invalid={Boolean(typeError)}
                                            >
                                                <option value="">Select a type</option>
                                                {questionTypes.map((type) => <option key={type.key} value={type.key}>{type.name}</option>)}
                                            </SelectField>
                                            {typeError && <p className="mt-1 text-sm text-danger" role="alert">{typeError}</p>}
                                        </div>
                                        <div className="min-w-0">
                                            <Label htmlFor={`${question.id}-marks`}>Marks</Label>
                                            <Input
                                                id={`${question.id}-marks`}
                                                type="number"
                                                min="0.01"
                                                max="999.99"
                                                step="0.01"
                                                required
                                                value={question.default_marks}
                                                readOnly={question.parts.length > 0}
                                                onChange={(event) => updateQuestion(question.id, (item) => ({ ...item, default_marks: event.target.value }))}
                                                aria-invalid={Boolean(marksError)}
                                                className={`mt-1.5 h-10 px-2.5 text-sm ${question.parts.length > 0 ? 'bg-background' : ''}`}
                                            />
                                            {question.parts.length > 0 && <p className="mt-1 text-xs text-muted-text">Calculated from the part marks.</p>}
                                            {marksError && <p className="mt-1 text-sm text-danger" role="alert">{marksError}</p>}
                                        </div>
                                        <div className="min-w-0">
                                            <Label htmlFor={`${question.id}-clo`}>CLO <span aria-hidden="true">*</span></Label>
                                            <SelectField
                                                id={`${question.id}-clo`}
                                                containerClassName="mt-1.5"
                                                className="h-10 px-2.5 pr-8 text-xs"
                                                required
                                                value={question.clo_id}
                                                disabled={!selectedCourse || selectedCourse.clos.length === 0}
                                                onChange={(event) => updateQuestion(question.id, (item) => ({ ...item, clo_id: event.target.value }))}
                                                aria-invalid={Boolean(fieldError(errorMap, `questions.${index}.clo_id`))}
                                            >
                                                <option value="">Select CLO</option>
                                                {selectedCourse?.clos.map((clo) => (
                                                    <option key={clo.id} value={clo.id}>{clo.code}</option>
                                                ))}
                                            </SelectField>
                                            {fieldError(errorMap, `questions.${index}.clo_id`) && (
                                                <p className="mt-1 text-sm text-danger" role="alert">
                                                    {fieldError(errorMap, `questions.${index}.clo_id`)}
                                                </p>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <Label htmlFor={`${question.id}-topic`}>Topic <span aria-hidden="true">*</span></Label>
                                            <SelectField
                                                id={`${question.id}-topic`}
                                                containerClassName="mt-1.5"
                                                className="h-10 px-2.5 pr-8 text-xs"
                                                required
                                                value={question.topic_id}
                                                disabled={!selectedCourse || selectedCourse.topics.length === 0}
                                                onChange={(event) => updateQuestion(question.id, (item) => ({ ...item, topic_id: event.target.value }))}
                                                aria-invalid={Boolean(fieldError(errorMap, `questions.${index}.topic_id`))}
                                            >
                                                <option value="">Select topic</option>
                                                {selectedCourse?.topics.map((topic) => (
                                                    <option key={topic.id} value={topic.id}>{topic.name}</option>
                                                ))}
                                            </SelectField>
                                            {fieldError(errorMap, `questions.${index}.topic_id`) && (
                                                <p className="mt-1 text-sm text-danger" role="alert">
                                                    {fieldError(errorMap, `questions.${index}.topic_id`)}
                                                </p>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <Label htmlFor={`${question.id}-difficulty`}>Difficulty <span aria-hidden="true">*</span></Label>
                                            <SelectField
                                                id={`${question.id}-difficulty`}
                                                containerClassName="mt-1.5"
                                                className="h-10 px-2.5 pr-8 text-xs"
                                                required
                                                value={question.difficulty_level}
                                                onChange={(event) => updateQuestion(question.id, (item) => ({ ...item, difficulty_level: event.target.value }))}
                                                aria-invalid={Boolean(fieldError(errorMap, `questions.${index}.difficulty_level`))}
                                            >
                                                <option value="">Select difficulty</option>
                                                <option value="Easy">Easy</option>
                                                <option value="Medium">Medium</option>
                                                <option value="Hard">Hard</option>
                                            </SelectField>
                                            {fieldError(errorMap, `questions.${index}.difficulty_level`) && (
                                                <p className="mt-1 text-sm text-danger" role="alert">
                                                    {fieldError(errorMap, `questions.${index}.difficulty_level`)}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="mt-5 min-w-0">
                                        <Label htmlFor={`${question.id}-prompt`}>Question text</Label>
                                        <div className={`mt-1.5 min-w-0 overflow-hidden ${promptError ? 'border-b border-danger' : ''}`}>
                                            <Suspense fallback={<div className="flex h-48 items-center justify-center text-sm text-muted-text" role="status">Loading question editor…</div>}>
                                                <QuestionRichTextEditor
                                                    id={`${question.id}-prompt`}
                                                    value={question.prompt_text}
                                                    onChange={(content) => updateQuestion(question.id, (item) => ({ ...item, prompt_text: content }))}
                                                    placeholder="Write your question"
                                                    height={220}
                                                />
                                            </Suspense>
                                        </div>
                                        {promptError && <p className="mt-1.5 text-sm text-danger" role="alert">{promptError}</p>}
                                    </div>

                                    <fieldset className="mt-6 border-t border-border pt-5">
                                        <legend className="text-sm font-semibold text-ink">Question parts</legend>
                                        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                                            <p className="text-xs text-muted-text">Add parts such as (a), (b), and (c). Part marks determine the question total.</p>
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                size="sm"
                                                disabled={question.parts.length >= 26}
                                                onClick={() => updateParts(question.id, [
                                                    ...question.parts,
                                                    {
                                                        id: `part-${crypto.randomUUID()}`,
                                                        text: '',
                                                        marks: '1',
                                                        suggested_answer: '',
                                                        answer_space_cm: '',
                                                    },
                                                ])}
                                            >
                                                + Add part
                                            </Button>
                                        </div>
                                        {question.parts.length > 0 && (
                                            <div className="mt-4 space-y-3">
                                                {question.parts.map((part, partIndex) => {
                                                    const estimatedSpace = Math.max(5, (Number(part.marks) || 0) * 2.5);
                                                    return (
                                                        <div key={part.id} className="rounded-lg border border-border bg-background p-4">
                                                            <div className="mb-3 flex items-center justify-between gap-3">
                                                                <h3 className="text-sm font-semibold text-ink">
                                                                    Part ({String.fromCharCode(97 + partIndex)})
                                                                </h3>
                                                                <div className="flex items-center gap-1">
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        disabled={partIndex === 0}
                                                                        aria-label={`Move part ${partIndex + 1} up`}
                                                                        onClick={() => {
                                                                            const parts = [...question.parts];
                                                                            [parts[partIndex - 1], parts[partIndex]] = [parts[partIndex], parts[partIndex - 1]];
                                                                            updateParts(question.id, parts);
                                                                        }}
                                                                    >
                                                                        <span aria-hidden="true">↑</span>
                                                                    </Button>
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        disabled={partIndex === question.parts.length - 1}
                                                                        aria-label={`Move part ${partIndex + 1} down`}
                                                                        onClick={() => {
                                                                            const parts = [...question.parts];
                                                                            [parts[partIndex], parts[partIndex + 1]] = [parts[partIndex + 1], parts[partIndex]];
                                                                            updateParts(question.id, parts);
                                                                        }}
                                                                    >
                                                                        <span aria-hidden="true">↓</span>
                                                                    </Button>
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        aria-label={`Remove part ${partIndex + 1}`}
                                                                        onClick={() => updateParts(
                                                                            question.id,
                                                                            question.parts.filter((_, currentIndex) => currentIndex !== partIndex),
                                                                        )}
                                                                        className="text-danger hover:bg-danger-bg hover:text-danger"
                                                                    >
                                                                        <TrashIcon />
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                            <Label htmlFor={`${part.id}-text`}>Part prompt</Label>
                                                            <textarea
                                                                id={`${part.id}-text`}
                                                                value={part.text}
                                                                maxLength={50000}
                                                                required
                                                                onChange={(event) => updateParts(question.id, question.parts.map((item, currentIndex) =>
                                                                    currentIndex === partIndex ? { ...item, text: event.target.value } : item,
                                                                ))}
                                                                className="mt-1.5 min-h-20 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                                                aria-invalid={Boolean(fieldError(errorMap, `questions.${index}.parts.${partIndex}.text`))}
                                                            />
                                                            {fieldError(errorMap, `questions.${index}.parts.${partIndex}.text`) && (
                                                                <p className="mt-1 text-sm text-danger" role="alert">
                                                                    {fieldError(errorMap, `questions.${index}.parts.${partIndex}.text`)}
                                                                </p>
                                                            )}
                                                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                                                <div>
                                                                    <Label htmlFor={`${part.id}-marks`}>Part marks</Label>
                                                                    <Input
                                                                        id={`${part.id}-marks`}
                                                                        type="number"
                                                                        min="0.01"
                                                                        max="999.99"
                                                                        step="0.01"
                                                                        required
                                                                        value={part.marks}
                                                                        onChange={(event) => updateParts(question.id, question.parts.map((item, currentIndex) =>
                                                                            currentIndex === partIndex ? { ...item, marks: event.target.value } : item,
                                                                        ))}
                                                                        className="mt-1.5 h-10 px-2.5 text-sm"
                                                                        aria-invalid={Boolean(fieldError(errorMap, `questions.${index}.parts.${partIndex}.marks`))}
                                                                    />
                                                                    {fieldError(errorMap, `questions.${index}.parts.${partIndex}.marks`) && (
                                                                        <p className="mt-1 text-sm text-danger" role="alert">
                                                                            {fieldError(errorMap, `questions.${index}.parts.${partIndex}.marks`)}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                <div>
                                                                    <Label htmlFor={`${part.id}-answer-space`}>Answer space (cm)</Label>
                                                                    <Input
                                                                        id={`${part.id}-answer-space`}
                                                                        type="number"
                                                                        min="0.1"
                                                                        max="100"
                                                                        step="0.1"
                                                                        value={part.answer_space_cm}
                                                                        onChange={(event) => updateParts(question.id, question.parts.map((item, currentIndex) =>
                                                                            currentIndex === partIndex ? { ...item, answer_space_cm: event.target.value } : item,
                                                                        ))}
                                                                        placeholder={`Auto (about ${estimatedSpace.toFixed(1)} cm)`}
                                                                        className="mt-1.5 h-10 px-2.5 text-sm"
                                                                        aria-invalid={Boolean(fieldError(errorMap, `questions.${index}.parts.${partIndex}.answer_space_cm`))}
                                                                    />
                                                                    {fieldError(errorMap, `questions.${index}.parts.${partIndex}.answer_space_cm`) && (
                                                                        <p className="mt-1 text-sm text-danger" role="alert">
                                                                            {fieldError(errorMap, `questions.${index}.parts.${partIndex}.answer_space_cm`)}
                                                                        </p>
                                                                    )}
                                                                    <p className="mt-1 text-xs text-muted-text">Leave blank to use the template estimate.</p>
                                                                </div>
                                                            </div>
                                                            <div className="mt-3">
                                                                <Label htmlFor={`${part.id}-answer`}>Suggested answer or grading guidance (optional)</Label>
                                                                <textarea
                                                                    id={`${part.id}-answer`}
                                                                    value={part.suggested_answer}
                                                                    maxLength={50000}
                                                                    onChange={(event) => updateParts(question.id, question.parts.map((item, currentIndex) =>
                                                                        currentIndex === partIndex ? { ...item, suggested_answer: event.target.value } : item,
                                                                    ))}
                                                                    className="mt-1.5 min-h-16 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                                                    aria-invalid={Boolean(fieldError(errorMap, `questions.${index}.parts.${partIndex}.suggested_answer`))}
                                                                />
                                                                {fieldError(errorMap, `questions.${index}.parts.${partIndex}.suggested_answer`) && (
                                                                    <p className="mt-1 text-sm text-danger" role="alert">
                                                                        {fieldError(errorMap, `questions.${index}.parts.${partIndex}.suggested_answer`)}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </fieldset>

                                    {question.type === 'essay' && (
                                        <details className="essay-answer-disclosure mt-5 min-w-0 rounded-lg border border-border bg-background/60">
                                            <summary className="flex cursor-pointer list-none flex-col items-center justify-center gap-0 px-4 py-2 text-center text-sm font-semibold leading-5 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                                                <span>Suggested answer</span>
                                                <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className="essay-answer-chevron size-3.5 text-muted-text">
                                                    <path d="m3.5 6 4.5 4 4.5-4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
                                                </svg>
                                            </summary>
                                            <div className="grid min-w-0 gap-5 border-t border-border p-4">
                                                <div className="min-w-0">
                                                    <Label htmlFor={`${question.id}-suggested-answer`}>Answer and grading guidance</Label>
                                                    <div className={`mt-1.5 min-w-0 overflow-hidden ${suggestedAnswerError ? 'border-b border-danger' : ''}`}>
                                                        <Suspense fallback={<div className="flex h-12 items-center justify-center text-sm text-muted-text" role="status">Loading text editor…</div>}>
                                                            <QuestionRichTextEditor
                                                                id={`${question.id}-suggested-answer`}
                                                                value={question.suggested_answer}
                                                                onChange={(content) => updateQuestion(question.id, (item) => ({ ...item, suggested_answer: content }))}
                                                                placeholder="Write the answer or grading guidance"
                                                                height={120}
                                                            />
                                                        </Suspense>
                                                    </div>
                                                    {suggestedAnswerError && <p className="mt-1.5 text-sm text-danger" role="alert">{suggestedAnswerError}</p>}
                                                </div>
                                            </div>
                                        </details>
                                    )}

                                    {question.type === 'multiple_choice' && (
                                        <fieldset className="mt-6 border-t border-border pt-5">
                                            <legend className="text-sm font-semibold text-ink">Answer options</legend>
                                            <p className="mt-1 text-xs text-muted-text">Choose the radio button beside the correct answer.</p>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                disabled={question.options.length >= 10}
                                                onClick={() => updateQuestion(question.id, (item) => ({
                                                    ...item,
                                                    options: [...item.options, { id: `option-${crypto.randomUUID()}`, text: '' }],
                                                }))}
                                                className="mb-2 h-8 px-2 text-muted-text/70 hover:bg-background hover:text-ink"
                                            >
                                                <span aria-hidden="true" className="text-lg font-normal leading-none">+</span>
                                                Add option
                                            </Button>
                                            <div className="space-y-2">
                                                {question.options.map((option, optionIndex) => (
                                                    <div key={option.id} className="flex min-w-0 items-center gap-3">
                                                        <input
                                                            type="radio"
                                                            name={`${question.id}-correct-answer`}
                                                            aria-label={`Mark option ${optionIndex + 1} as correct`}
                                                            checked={question.correct_option === optionIndex}
                                                            onChange={() => updateQuestion(question.id, (item) => ({ ...item, correct_option: optionIndex }))}
                                                            className="size-4 shrink-0 accent-primary"
                                                        />
                                                        <Input
                                                            value={option.text}
                                                            maxLength={1000}
                                                            onChange={(event) => updateQuestion(question.id, (item) => ({
                                                                ...item,
                                                                options: item.options.map((current, currentIndex) =>
                                                                    currentIndex === optionIndex ? { ...current, text: event.target.value } : current,
                                                                ),
                                                            }))}
                                                            placeholder={`Option ${optionIndex + 1}`}
                                                            aria-label={`Question ${index + 1}, option ${optionIndex + 1}`}
                                                            aria-invalid={Boolean(optionsError)}
                                                        />
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            disabled={question.options.length <= 1}
                                                            onClick={() => updateQuestion(question.id, (item) => {
                                                                const options = item.options.filter((_, currentIndex) => currentIndex !== optionIndex);
                                                                const correct = item.correct_option === optionIndex
                                                                    ? null
                                                                    : item.correct_option !== null && item.correct_option > optionIndex
                                                                        ? item.correct_option - 1
                                                                        : item.correct_option;
                                                                return { ...item, options, correct_option: correct };
                                                            })}
                                                            aria-label={`Remove option ${optionIndex + 1}`}
                                                            title={`Remove option ${optionIndex + 1}`}
                                                            className="shrink-0 text-muted-text hover:bg-danger-bg hover:text-danger"
                                                        >
                                                            <TrashIcon />
                                                        </Button>
                                                    </div>
                                                ))}
                                            </div>
                                            {(optionsError || correctError) && <p className="mt-2 text-sm text-danger" role="alert">{optionsError ?? correctError}</p>}
                                        </fieldset>
                                    )}

                                </section>
                            );
                        })}
                    </div>

                    {errors.questions && <p className="text-sm text-danger" role="alert">{errors.questions}</p>}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm font-medium text-ink">Total: {formatMarks(totalMarks)} marks</p>
                    </div>

                    <footer className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
                        <Button asChild type="button" variant="secondary">
                            <Link href={editingQuestion ? `/lecturer/questions/${editingQuestion.id}` : '/lecturer/questions'}>Cancel</Link>
                        </Button>
                        <Button type="submit" disabled={processing || !data.course_id || questionTypes.length === 0} className="sm:min-w-36">
                            Save &amp; Submit
                        </Button>
                    </footer>
                    </div>

                    <aside aria-label="Question tools" className="flex justify-center gap-2 lg:sticky lg:top-24 lg:flex-col">
                        {!editingQuestion && (
                            <Button type="button" variant="ghost" size="icon" onClick={addQuestion} aria-label="Add question" title="Add question">
                                <span aria-hidden="true" className="text-2xl font-normal leading-none">+</span>
                            </Button>
                        )}
                    </aside>
                </form>
            </div>

            {confirmingSave && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setConfirmingSave(false);
                }}>
                    <section role="alertdialog" aria-modal="true" aria-labelledby="save-confirmation-title" aria-describedby="save-confirmation-description" className="w-full max-w-md rounded-xl bg-surface p-6 shadow-[var(--surface-shadow)]">
                        <h2 id="save-confirmation-title" className="text-lg font-semibold text-ink">
                            {editingQuestion ? 'Submit this revision for review?' : 'Submit questions for review?'}
                        </h2>
                        <p id="save-confirmation-description" className="mt-2 text-sm leading-6 text-muted-text">
                            {editingQuestion
                                ? 'Send this revised question to the moderator for review?'
                                : 'Send all question cards to the moderator for review?'}
                        </p>
                        <div className="mt-6 flex justify-end gap-3">
                            <Button type="button" variant="outline" onClick={() => setConfirmingSave(false)}>Cancel</Button>
                            <Button type="button" disabled={processing} onClick={confirmSave}>
                                {processing ? 'Submitting…' : 'Save & Submit'}
                            </Button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}