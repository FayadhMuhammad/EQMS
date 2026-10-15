import { Link, useForm, usePage } from '@inertiajs/react';
import { lazy, Suspense, useRef, useState, type DragEvent, type FormEvent } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/ui/select-field';
import { formatMarks } from '@/lib/formatMarks';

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

function fileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('The selected image could not be read.'));
        reader.onload = () => {
            if (typeof reader.result === 'string') resolve(reader.result);
            else reject(new Error('The selected image could not be read.'));
        };
        reader.readAsDataURL(file);
    });
}

function escapeAttribute(value: string): string {
    return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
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
            className="cursor-grab touch-none rounded-md p-2 text-slate-500 hover:bg-slate-100 active:cursor-grabbing"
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
    const [imageError, setImageError] = useState('');
    const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
    const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
    const editors = useRef<Record<string, { element: HTMLDivElement; insertContent: (content: string) => void } | null>>({});
    const imageInputs = useRef<Record<string, HTMLInputElement | null>>({});
    const submissionInFlight = useRef(false);
    const selectedCourse = courses.find((course) => String(course.id) === data.course_id);
    const departmentOptions = [
        ...departments.map((department) => ({ id: String(department.id), name: department.name })),
        ...(courses.some((course) => course.department_id === null)
            ? [{ id: 'unassigned', name: 'Unassigned department' }]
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

    const addImage = async (questionId: string, file: File) => {
        if (file.size > 5 * 1024 * 1024) {
            setImageError('Choose an image no larger than 5 MB.');
            return;
        }
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            setImageError('Choose a JPG, PNG, or WebP image.');
            return;
        }

        try {
            const token = crypto.randomUUID().replaceAll('-', '');
            const dataUrl = await fileAsDataUrl(file);
            const editor = editors.current[questionId];
            if (!editor) {
                setImageError('The question editor is still loading. Try again shortly.');
                return;
            }

            editor.insertContent(
                `<p><img src="${dataUrl}" data-eqms-token="${token}" alt="${escapeAttribute(file.name)}"></p>`,
            );
            updateQuestion(questionId, (question) => ({
                ...question,
                image_files: { ...question.image_files, [token]: file },
            }));
            setImageError('');
        } catch (error) {
            setImageError(error instanceof Error ? error.message : 'The selected image could not be inserted.');
        }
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
        <main className="min-w-0 flex-1 bg-slate-50 text-slate-900">
            <LecturerNavigation />
            <div className="mx-auto w-full max-w-4xl px-4 py-7 pb-12 sm:px-6 sm:py-9 sm:pb-16">
                <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">Lecturer workspace</p>
                        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                            {editingQuestion ? 'Edit question' : 'Write a question'}
                        </h1>
                    </div>
                </header>

                <form onSubmit={requestSave} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_4.5rem]">
                    <div className="min-w-0 space-y-4">
                    <section aria-label="Question course selection" className="grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[3fr_7fr] sm:gap-4 sm:p-5">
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
                            {errors.department_id && <p className="mt-1.5 text-sm text-red-700" role="alert">{errors.department_id}</p>}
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
                            {errors.course_id && <p className="mt-1.5 text-sm text-red-700" role="alert">{errors.course_id}</p>}
                        </div>
                        {courses.length === 0 && (
                            <p className="sm:col-span-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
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
                                    className={`relative min-w-0 rounded-xl border border-slate-200 bg-white px-5 pb-5 pt-10 shadow-sm sm:px-6 sm:pb-6 ${draggedBlockId === block.id ? 'opacity-60' : ''}`}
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
                                        className="absolute right-3 top-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                                    >
                                        <TrashIcon />
                                    </Button>
                                    <h2 id={`${question.id}-heading`} className="mb-5 text-lg font-semibold text-slate-900">
                                        Question {questionNumber}
                                    </h2>
                                    <input
                                        ref={(element) => { imageInputs.current[question.id] = element; }}
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        className="sr-only"
                                        aria-label={`Choose image for question ${questionNumber}`}
                                        onChange={(event) => {
                                            const file = event.target.files?.[0];
                                            if (file) void addImage(question.id, file);
                                            event.currentTarget.value = '';
                                        }}
                                    />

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
                                            {typeError && <p className="mt-1 text-sm text-red-700" role="alert">{typeError}</p>}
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
                                                className={`mt-1.5 h-10 px-2.5 text-sm ${question.parts.length > 0 ? 'bg-slate-100' : ''}`}
                                            />
                                            {question.parts.length > 0 && <p className="mt-1 text-xs text-slate-500">Calculated from the part marks.</p>}
                                            {marksError && <p className="mt-1 text-sm text-red-700" role="alert">{marksError}</p>}
                                        </div>
                                        <div className="min-w-0">
                                            <Label htmlFor={`${question.id}-clo`}>CLO</Label>
                                            <SelectField
                                                id={`${question.id}-clo`}
                                                containerClassName="mt-1.5"
                                                className="h-10 px-2.5 pr-8 text-xs"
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
                                                <p className="mt-1 text-sm text-red-700" role="alert">
                                                    {fieldError(errorMap, `questions.${index}.clo_id`)}
                                                </p>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <Label htmlFor={`${question.id}-topic`}>Topic</Label>
                                            <SelectField
                                                id={`${question.id}-topic`}
                                                containerClassName="mt-1.5"
                                                className="h-10 px-2.5 pr-8 text-xs"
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
                                                <p className="mt-1 text-sm text-red-700" role="alert">
                                                    {fieldError(errorMap, `questions.${index}.topic_id`)}
                                                </p>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <Label htmlFor={`${question.id}-difficulty`}>Difficulty</Label>
                                            <SelectField
                                                id={`${question.id}-difficulty`}
                                                containerClassName="mt-1.5"
                                                className="h-10 px-2.5 pr-8 text-xs"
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
                                                <p className="mt-1 text-sm text-red-700" role="alert">
                                                    {fieldError(errorMap, `questions.${index}.difficulty_level`)}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="mt-5 min-w-0">
                                        <Label htmlFor={`${question.id}-prompt`}>Question text</Label>
                                        <div className={`mt-1.5 min-w-0 overflow-hidden ${promptError ? 'border-b border-red-600' : ''}`}>
                                            <Suspense fallback={<div className="flex h-48 items-center justify-center text-sm text-slate-500" role="status">Loading question editor…</div>}>
                                                <QuestionRichTextEditor
                                                    id={`${question.id}-prompt`}
                                                    value={question.prompt_text}
                                                    onChange={(content) => updateQuestion(question.id, (item) => ({ ...item, prompt_text: content }))}
                                                    onEditorInit={(editor) => {
                                                        editors.current[question.id] = editor;
                                                    }}
                                                    onEditorFocus={() => setActiveQuestionId(question.id)}
                                                    placeholder="Write your question"
                                                    height={220}
                                                />
                                            </Suspense>
                                        </div>
                                        {promptError && <p className="mt-1.5 text-sm text-red-700" role="alert">{promptError}</p>}
                                        {imageError && <p className="mt-1 text-sm text-red-700" role="alert">{imageError}</p>}
                                    </div>

                                    <fieldset className="mt-6 border-t border-slate-200 pt-5">
                                        <legend className="text-sm font-semibold text-slate-900">Question parts</legend>
                                        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                                            <p className="text-xs text-slate-600">Add parts such as (a), (b), and (c). Part marks determine the question total.</p>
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
                                                        <div key={part.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                                                            <div className="mb-3 flex items-center justify-between gap-3">
                                                                <h3 className="text-sm font-semibold text-slate-800">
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
                                                                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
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
                                                                className="mt-1.5 min-h-20 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                                                                aria-invalid={Boolean(fieldError(errorMap, `questions.${index}.parts.${partIndex}.text`))}
                                                            />
                                                            {fieldError(errorMap, `questions.${index}.parts.${partIndex}.text`) && (
                                                                <p className="mt-1 text-sm text-red-700" role="alert">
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
                                                                        <p className="mt-1 text-sm text-red-700" role="alert">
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
                                                                        <p className="mt-1 text-sm text-red-700" role="alert">
                                                                            {fieldError(errorMap, `questions.${index}.parts.${partIndex}.answer_space_cm`)}
                                                                        </p>
                                                                    )}
                                                                    <p className="mt-1 text-xs text-slate-500">Leave blank to use the template estimate.</p>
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
                                                                    className="mt-1.5 min-h-16 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                                                                    aria-invalid={Boolean(fieldError(errorMap, `questions.${index}.parts.${partIndex}.suggested_answer`))}
                                                                />
                                                                {fieldError(errorMap, `questions.${index}.parts.${partIndex}.suggested_answer`) && (
                                                                    <p className="mt-1 text-sm text-red-700" role="alert">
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
                                        <details className="essay-answer-disclosure mt-5 min-w-0 rounded-lg border border-slate-200 bg-slate-50/60">
                                            <summary className="flex cursor-pointer list-none flex-col items-center justify-center gap-0 px-4 py-2 text-center text-sm font-semibold leading-5 text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">
                                                <span>Suggested answer</span>
                                                <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className="essay-answer-chevron size-3.5 text-slate-500">
                                                    <path d="m3.5 6 4.5 4 4.5-4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
                                                </svg>
                                            </summary>
                                            <div className="grid min-w-0 gap-5 border-t border-slate-200 p-4">
                                                <div className="min-w-0">
                                                    <Label htmlFor={`${question.id}-suggested-answer`}>Answer and grading guidance</Label>
                                                    <div className={`mt-1.5 min-w-0 overflow-hidden ${suggestedAnswerError ? 'border-b border-red-600' : ''}`}>
                                                        <Suspense fallback={<div className="flex h-12 items-center justify-center text-sm text-slate-500" role="status">Loading text editor…</div>}>
                                                            <QuestionRichTextEditor
                                                                id={`${question.id}-suggested-answer`}
                                                                value={question.suggested_answer}
                                                                onChange={(content) => updateQuestion(question.id, (item) => ({ ...item, suggested_answer: content }))}
                                                                placeholder="Write the answer or grading guidance"
                                                                height={120}
                                                            />
                                                        </Suspense>
                                                    </div>
                                                    {suggestedAnswerError && <p className="mt-1.5 text-sm text-red-700" role="alert">{suggestedAnswerError}</p>}
                                                </div>
                                            </div>
                                        </details>
                                    )}

                                    {question.type === 'multiple_choice' && (
                                        <fieldset className="mt-6 border-t border-slate-200 pt-5">
                                            <legend className="text-sm font-semibold text-slate-900">Answer options</legend>
                                            <p className="mt-1 text-xs text-slate-600">Choose the radio button beside the correct answer.</p>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                disabled={question.options.length >= 10}
                                                onClick={() => updateQuestion(question.id, (item) => ({
                                                    ...item,
                                                    options: [...item.options, { id: `option-${crypto.randomUUID()}`, text: '' }],
                                                }))}
                                                className="mb-2 h-8 px-2 text-slate-500/70 hover:bg-slate-100 hover:text-slate-800"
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
                                                            className="size-4 shrink-0 accent-blue-800"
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
                                                            className="shrink-0 text-slate-400 hover:bg-red-50 hover:text-red-700"
                                                        >
                                                            <TrashIcon />
                                                        </Button>
                                                    </div>
                                                ))}
                                            </div>
                                            {(optionsError || correctError) && <p className="mt-2 text-sm text-red-700" role="alert">{optionsError ?? correctError}</p>}
                                        </fieldset>
                                    )}

                                </section>
                            );
                        })}
                    </div>

                    {errors.questions && <p className="text-sm text-red-700" role="alert">{errors.questions}</p>}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm font-medium text-slate-700">Total: {formatMarks(totalMarks)} marks</p>
                    </div>

                    <footer className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
                        <Button asChild type="button" variant="secondary">
                            <Link href={editingQuestion ? `/lecturer/questions/${editingQuestion.id}` : '/lecturer/questions'}>Cancel</Link>
                        </Button>
                        <Button type="submit" disabled={processing || !data.course_id || questionTypes.length === 0} className="sm:min-w-36">
                            {editingQuestion ? 'Save revision' : 'Save as Draft'}
                        </Button>
                    </footer>
                    </div>

                    <aside aria-label="Question tools" className="flex justify-center gap-2 lg:sticky lg:top-24 lg:flex-col">
                        {!editingQuestion && (
                            <Button type="button" variant="ghost" size="icon" onClick={addQuestion} aria-label="Add question" title="Add question">
                                <span aria-hidden="true" className="text-2xl font-normal leading-none">+</span>
                            </Button>
                        )}
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={!activeQuestionId}
                            onClick={() => activeQuestionId && imageInputs.current[activeQuestionId]?.click()}
                            aria-label="Add image to active question"
                            title="Add image to active question"
                        >
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                                <rect x="3" y="3" width="18" height="18" rx="2" />
                                <circle cx="8.5" cy="8.5" r="1.5" />
                                <path d="m21 15-5-5L5 21" />
                            </svg>
                        </Button>
                    </aside>
                </form>
            </div>

            {confirmingSave && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setConfirmingSave(false);
                }}>
                    <section role="alertdialog" aria-modal="true" aria-labelledby="save-confirmation-title" aria-describedby="save-confirmation-description" className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
                        <h2 id="save-confirmation-title" className="text-lg font-semibold text-slate-950">
                            {editingQuestion ? 'Save question revision?' : 'Save question drafts?'}
                        </h2>
                        <p id="save-confirmation-description" className="mt-2 text-sm leading-6 text-slate-600">
                            {editingQuestion
                                ? 'Save your changes as a new revision of this question?'
                                : 'Save all question cards to your Question Bank as drafts?'}
                        </p>
                        <div className="mt-6 flex justify-end gap-3">
                            <Button type="button" variant="outline" onClick={() => setConfirmingSave(false)}>Cancel</Button>
                            <Button type="button" disabled={processing} onClick={confirmSave}>
                                {processing ? 'Saving…' : editingQuestion ? 'Save revision' : 'Save drafts'}
                            </Button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}