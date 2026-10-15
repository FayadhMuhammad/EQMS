import { Link, useForm, usePage } from '@inertiajs/react';
import { lazy, Suspense, type FormEvent } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/ui/select-field';

interface AcademicOption {
    id: number;
    name?: string;
    code?: string;
    description?: string;
}

interface CourseOption {
    id: number;
    code: string;
    title: string;
    topics?: AcademicOption[] | null;
    clos?: AcademicOption[] | null;
}

interface QuestionPartForm {
    key: string;
    prompt_text: string;
    marks: string;
    suggested_answer: string;
    answer_space_cm: string;
}

interface QuestionForm {
    course_id: string;
    question_type_id: string;
    prompt_text: string;
    suggested_answer: string;
    marking_scheme: string;
    default_marks: string;
    section: string;
    question_number: string;
    difficulty_level: string;
    topic_ids: number[];
    clo_ids: number[];
    parts: QuestionPartForm[];
}

interface CreatePageProps {
    [key: string]: unknown;
    courses?: CourseOption[] | null;
    questionTypes?: { id: number; name: string }[] | null;
    question?: Omit<QuestionForm, 'course_id' | 'question_type_id' | 'parts'> & {
        id: number;
        course_id: number;
        question_type_id: number | null;
        parts: Omit<QuestionPartForm, 'key'>[];
        status: string;
        revision_number: number;
    };
}

const QuestionRichTextEditor = lazy(() => import('@/components/lecturer/QuestionRichTextEditor'));

function RichTextField({
    id,
    value,
    onChange,
    placeholder,
    invalid,
    errorId,
    editorHeight = 340,
}: {
    id: string;
    value: string;
    onChange: (content: string) => void;
    placeholder: string;
    invalid: boolean;
    errorId?: string;
    editorHeight?: number;
}) {
    return (
        <div
            id={`${id}-editor`}
            aria-invalid={invalid}
            aria-describedby={errorId}
            className={`mt-2 min-w-0 overflow-hidden rounded-lg border bg-white transition focus-within:ring-4 focus-within:ring-blue-700/10 ${invalid ? 'border-destructive' : 'border-slate-300'}`}
        >
            <Suspense fallback={<div className="flex items-center justify-center text-sm text-slate-500" style={{ height: editorHeight }} role="status">Loading rich-text editor…</div>}>
                <QuestionRichTextEditor
                    id={id}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    height={editorHeight}
                />
            </Suspense>
        </div>
    );
}

function FieldError({ id, message }: { id: string; message?: string }) {
    if (!message) {
        return null;
    }

    return <p id={id} className="mt-2 text-sm text-red-700" role="alert">{message}</p>;
}

export default function Create() {
    const { courses, questionTypes, question } = usePage<CreatePageProps>().props;
    const {
        data,
        setData,
        post,
        put,
        processing,
        errors,
        reset,
    } = useForm<QuestionForm>({
        course_id: question ? String(question.course_id) : '',
        question_type_id: question?.question_type_id ? String(question.question_type_id) : '',
        prompt_text: question?.prompt_text ?? '',
        suggested_answer: question?.suggested_answer ?? '',
        marking_scheme: question?.marking_scheme ?? '',
        default_marks: question?.default_marks ?? '',
        section: question?.section ?? '',
        question_number: question?.question_number ?? '',
        difficulty_level: question?.difficulty_level ?? '',
        topic_ids: question?.topic_ids ?? [],
        clo_ids: question?.clo_ids ?? [],
        parts: (question?.parts ?? []).map((part, index) => ({ ...part, key: `part-${index}` })),
    });
    const courseList = courses ?? [];
    const selectedCourse = courseList.find((course) => String(course.id) === data.course_id);
    const topicList = selectedCourse?.topics ?? [];
    const cloList = selectedCourse?.clos ?? [];
    const cancelHref = question ? `/lecturer/questions/${question.id}` : '/lecturer/questions';
    const partMarksTotal = data.parts.reduce((total, part) => total + (Number(part.marks) || 0), 0);
    const updateParts = (parts: QuestionPartForm[]) => setData((current) => ({
        ...current,
        parts,
        default_marks: parts.length
            ? parts.reduce((total, part) => total + (Number(part.marks) || 0), 0).toFixed(2)
            : '',
    }));
    const estimatedSpace = (marks: string) => Math.max(5, (Number(marks) || 0) * 2.5);

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (question) {
            put(`/lecturer/questions/${question.id}`);
        } else {
            post('/lecturer/questions', {
                onSuccess: () => reset(),
            });
        }
    };

    const toggleMetadataId = (
        field: 'topic_ids' | 'clo_ids',
        id: number,
        checked: boolean,
    ) => {
        setData((current) => {
            const selectedIds = current[field];

            return {
                ...current,
                [field]: checked
                    ? [id]
                    : selectedIds.filter((selectedId) => selectedId !== id),
            };
        });
    };

    return (
        <main className="flex-1 bg-slate-50 text-slate-900">
            <LecturerNavigation />
            <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
                <header className="mb-7">
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="font-sans text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                            {question ? 'Edit Question' : 'Write a question'}
                        </h1>
                        {question && (
                            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold capitalize text-blue-900 ring-1 ring-inset ring-blue-200">
                                {question.status.replace(/_/g, ' ')}
                            </span>
                        )}
                    </div>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                        {question
                            ? `Update the question and its academic context. Saving creates revision ${question.revision_number + 1} while preserving the current revision.`
                            : 'Create a question draft with its course context and assessment details.'}
                    </p>
                </header>

                <form onSubmit={submit} className="mx-auto grid w-full items-stretch gap-5 lg:grid-cols-[0.95fr_1.05fr] lg:gap-6">
                    <section
                        aria-label="Question details and academic metadata"
                        className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
                    >
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">Question details</p>
                                <h2 id="course-heading" className="mt-1 text-lg font-semibold text-slate-950">Assessment details</h2>
                            </div>

                            <div>
                                <Label htmlFor="course_id" className="text-sm font-medium text-slate-800">
                                    Course <span aria-hidden="true">*</span>
                                </Label>
                                <SelectField
                                    id="course_id"
                                    containerClassName="mt-2"
                                    required
                                    disabled={courseList.length === 0}
                                    value={data.course_id}
                                    onChange={(event) => {
                                        setData((current) => ({
                                            ...current,
                                            course_id: event.target.value,
                                            topic_ids: [],
                                            clo_ids: [],
                                        }));
                                    }}
                                    aria-invalid={Boolean(errors.course_id)}
                                    aria-describedby={errors.course_id ? 'course_id-error' : undefined}
                                >
                                    <option value="">Select a course</option>
                                    {courses?.map((course) => (
                                        <option key={course.id} value={course.id}>
                                            {course.code} — {course.title}
                                        </option>
                                    ))}
                                </SelectField>
                                <FieldError id="course_id-error" message={errors.course_id} />
                            </div>

                            {courseList.length === 0 && (
                                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-5 text-amber-950" role="status">
                                    No courses are available. An administrator must add a course before this question can be saved.
                                </div>
                            )}

                            <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 xl:grid-cols-[1.2fr_0.8fr_0.8fr_1fr_0.9fr]">
                                <div>
                                    <Label htmlFor="question_type_id" className="text-sm font-medium text-slate-800">Question type</Label>
                                    <SelectField
                                        id="question_type_id"
                                        containerClassName="mt-2"
                                        value={data.question_type_id}
                                        onChange={(event) => setData('question_type_id', event.target.value)}
                                        aria-invalid={Boolean(errors.question_type_id)}
                                        aria-describedby="question-type-help"
                                    >
                                        <option value="">Not specified</option>
                                        {questionTypes?.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                                    </SelectField>
                                    <FieldError id="question_type_id-error" message={errors.question_type_id} />
                                </div>

                                <div>
                                    <Label htmlFor="default_marks" className="text-sm font-medium text-slate-800">
                                        Marks <span aria-hidden="true">*</span>
                                    </Label>
                                    <Input
                                        id="default_marks"
                                        type="number"
                                        required
                                        min="0.01"
                                        max="999.99"
                                        step="0.01"
                                        value={data.default_marks}
                                        onChange={(event) => setData('default_marks', event.target.value)}
                                        readOnly={data.parts.length > 0}
                                        aria-invalid={Boolean(errors.default_marks)}
                                        aria-describedby={errors.default_marks ? 'default_marks-error' : undefined}
                                        placeholder="e.g. 5"
                                        className={`mt-2 h-12 ${data.parts.length > 0 ? 'bg-slate-50' : ''}`}
                                    />
                                    {data.parts.length > 0 && <p className="mt-1 text-xs text-slate-500">Calculated from the part marks below.</p>}
                                    <FieldError id="default_marks-error" message={errors.default_marks} />
                                </div>

                                <div>
                                    <Label htmlFor="section" className="text-sm font-medium text-slate-800">Section</Label>
                                    <Input
                                        id="section"
                                        value={data.section}
                                        maxLength={50}
                                        onChange={(event) => setData('section', event.target.value)}
                                        aria-invalid={Boolean(errors.section)}
                                        aria-describedby={errors.section ? 'section-error' : undefined}
                                        placeholder="e.g. A"
                                        className="mt-2 h-12"
                                    />
                                    <FieldError id="section-error" message={errors.section} />
                                </div>

                                <div>
                                    <Label htmlFor="question_number" className="whitespace-nowrap text-sm font-medium text-slate-800">Question number</Label>
                                    <Input
                                        id="question_number"
                                        value={data.question_number}
                                        maxLength={50}
                                        onChange={(event) => setData('question_number', event.target.value)}
                                        aria-invalid={Boolean(errors.question_number)}
                                        aria-describedby={errors.question_number ? 'question_number-error' : undefined}
                                        placeholder="e.g. 1(a)"
                                        className="mt-2 h-12"
                                    />
                                    <FieldError id="question_number-error" message={errors.question_number} />
                                </div>

                                <div>
                                    <Label htmlFor="difficulty_level" className="text-sm font-medium text-slate-800">Difficulty</Label>
                                    <SelectField
                                        id="difficulty_level"
                                        containerClassName="mt-2"
                                        value={data.difficulty_level}
                                        onChange={(event) => setData('difficulty_level', event.target.value)}
                                        aria-invalid={Boolean(errors.difficulty_level)}
                                        aria-describedby={errors.difficulty_level ? 'difficulty_level-error' : undefined}
                                    >
                                        <option value="">Not specified</option>
                                        <option value="Easy">Easy</option>
                                        <option value="Medium">Medium</option>
                                        <option value="Hard">Hard</option>
                                    </SelectField>
                                    <FieldError id="difficulty_level-error" message={errors.difficulty_level} />
                                </div>
                            </div>

                            <div className="border-t border-slate-100 pt-4">
                                <div className="mb-3">
                                <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">Academic metadata</p>
                                <h2 id="academic-metadata-heading" className="mt-1 text-lg font-semibold text-slate-950">
                                    Topics and CLOs
                                </h2>
                                <p className="mt-1 text-xs text-slate-600">Select items for the chosen course.</p>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                            <fieldset aria-invalid={Boolean(errors.topic_ids)} className="min-w-0">
                                <legend className="text-sm font-medium text-slate-800">Topics</legend>
                                <div className="mt-2 max-h-28 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-2">
                                    {!data.course_id ? (
                                        <p className="text-sm text-slate-500">Select a course first.</p>
                                    ) : topicList.length === 0 ? (
                                        <p className="text-sm text-slate-500">No topics configured.</p>
                                    ) : (
                                        selectedCourse?.topics?.map((topic) => (
                                            <label key={topic.id} className="flex min-h-8 items-start gap-2 rounded-md px-1 py-1 text-xs text-slate-700 hover:bg-white">
                                                <input
                                                    type="radio"
                                                    name="topic_ids"
                                                    checked={data.topic_ids.includes(topic.id)}
                                                    onChange={(event) => toggleMetadataId('topic_ids', topic.id, event.target.checked)}
                                                    className="mt-0.5 size-4 shrink-0 border-slate-300 text-blue-800 focus:ring-blue-700"
                                                />
                                                <span>{topic.name}</span>
                                            </label>
                                        ))
                                    )}
                                </div>
                                <FieldError id="topic_ids-error" message={errors.topic_ids} />
                                {Object.entries(errors).filter(([key]) => /^topic_ids\.\d+$/.test(key)).map(([key, message]) => (
                                    <p key={key} className="mt-2 text-sm text-red-700" role="alert">{message}</p>
                                ))}
                            </fieldset>

                            <fieldset aria-invalid={Boolean(errors.clo_ids)} className="min-w-0">
                                <legend className="text-sm font-medium text-slate-800">Course Learning Outcomes (CLOs)</legend>
                                <div className="mt-2 max-h-28 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-2">
                                    {!data.course_id ? (
                                        <p className="text-sm text-slate-500">Select a course first.</p>
                                    ) : cloList.length === 0 ? (
                                        <p className="text-sm text-slate-500">No CLOs configured.</p>
                                    ) : (
                                        selectedCourse?.clos?.map((clo) => (
                                            <label key={clo.id} className="flex min-h-8 items-start gap-2 rounded-md px-1 py-1 text-xs text-slate-700 hover:bg-white">
                                                <input
                                                    type="radio"
                                                    name="clo_ids"
                                                    checked={data.clo_ids.includes(clo.id)}
                                                    onChange={(event) => toggleMetadataId('clo_ids', clo.id, event.target.checked)}
                                                    className="mt-0.5 size-4 shrink-0 border-slate-300 text-blue-800 focus:ring-blue-700"
                                                />
                                                <span>
                                                    {clo.code && <span className="font-medium">{clo.code}: </span>}
                                                    {clo.description}
                                                </span>
                                            </label>
                                        ))
                                    )}
                                </div>
                                <FieldError id="clo_ids-error" message={errors.clo_ids} />
                                {Object.entries(errors).filter(([key]) => /^clo_ids\.\d+$/.test(key)).map(([key, message]) => (
                                    <p key={key} className="mt-2 text-sm text-red-700" role="alert">{message}</p>
                                ))}
                            </fieldset>
                            </div>
                            </div>

                    </section>

                    <div className="min-w-0 space-y-5">
                        <section
                            aria-labelledby="question-content-heading"
                            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                        >
                            <div className="mb-4">
                                <h2 id="question-content-heading" className="text-lg font-semibold text-slate-950">Question prompt</h2>
                                <p className="mt-1 text-sm text-slate-600">Write the question content and format it as needed.</p>
                            </div>

                            <Label htmlFor="prompt_text" className="text-sm font-medium text-slate-800">
                                Question prompt <span aria-hidden="true">*</span>
                            </Label>
                            <RichTextField
                                id="prompt_text"
                                value={data.prompt_text}
                                onChange={(content) => setData('prompt_text', content)}
                                placeholder="Enter the question prompt"
                                invalid={Boolean(errors.prompt_text)}
                                errorId={errors.prompt_text ? 'prompt_text-error' : undefined}
                                editorHeight={340}
                            />
                            <FieldError id="prompt_text-error" message={errors.prompt_text} />
                        </section>

                        <section aria-labelledby="question-parts-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <h2 id="question-parts-heading" className="text-lg font-semibold text-slate-950">Parts</h2>
                                    <p className="mt-1 text-sm text-slate-600">Add sub-questions labelled a, b, c… Marks determine the question total.</p>
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={data.parts.length >= 26}
                                    onClick={() => updateParts([...data.parts, {
                                        key: `part-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                                        prompt_text: '',
                                        marks: '1',
                                        suggested_answer: '',
                                        answer_space_cm: '',
                                    }])}
                                >
                                    Add part
                                </Button>
                            </div>
                            {errors.parts && <p className="mt-3 text-sm text-red-700" role="alert">{errors.parts}</p>}
                            <div className="mt-4 space-y-3">
                                {data.parts.map((part, index) => (
                                    <div key={part.key} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                                        <div className="mb-3 flex items-center justify-between gap-3">
                                            <h3 className="font-semibold text-slate-900">{String.fromCharCode(97 + index)})</h3>
                                            <div className="flex gap-1">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="icon"
                                                    className="size-8 rounded-md"
                                                    disabled={index === 0}
                                                    aria-label={`Move part ${String.fromCharCode(97 + index)} up`}
                                                    onClick={() => {
                                                        const next = [...data.parts];
                                                        [next[index - 1], next[index]] = [next[index], next[index - 1]];
                                                        updateParts(next);
                                                    }}
                                                >
                                                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4"><path d="m7 14 5-5 5 5" /></svg>
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="icon"
                                                    className="size-8 rounded-md"
                                                    disabled={index === data.parts.length - 1}
                                                    aria-label={`Move part ${String.fromCharCode(97 + index)} down`}
                                                    onClick={() => {
                                                        const next = [...data.parts];
                                                        [next[index], next[index + 1]] = [next[index + 1], next[index]];
                                                        updateParts(next);
                                                    }}
                                                >
                                                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4"><path d="m7 10 5 5 5-5" /></svg>
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="size-8 rounded-md text-red-700 hover:bg-red-50 hover:text-red-800"
                                                    aria-label={`Remove part ${String.fromCharCode(97 + index)}`}
                                                    onClick={() => updateParts(data.parts.filter((item) => item.key !== part.key))}
                                                >
                                                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4"><path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6" /></svg>
                                                </Button>
                                            </div>
                                        </div>
                                        <Label htmlFor={`part-prompt-${part.key}`} className="text-xs font-medium text-slate-700">Part text</Label>
                                        <textarea
                                            id={`part-prompt-${part.key}`}
                                            value={part.prompt_text}
                                            onChange={(event) => updateParts(data.parts.map((item) => item.key === part.key ? { ...item, prompt_text: event.target.value } : item))}
                                            rows={3}
                                            maxLength={50000}
                                            required
                                            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                                        />
                                        <FieldError id={`parts.${index}.prompt_text-error`} message={errors[`parts.${index}.prompt_text`]} />
                                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                            <div>
                                                <Label htmlFor={`part-marks-${part.key}`} className="text-xs font-medium text-slate-700">Marks</Label>
                                                <Input
                                                    id={`part-marks-${part.key}`}
                                                    type="number"
                                                    min="0.01"
                                                    max="999.99"
                                                    step="0.01"
                                                    required
                                                    value={part.marks}
                                                    onChange={(event) => updateParts(data.parts.map((item) => item.key === part.key ? { ...item, marks: event.target.value } : item))}
                                                    className="mt-1 h-10"
                                                />
                                                <FieldError id={`parts.${index}.marks-error`} message={errors[`parts.${index}.marks`]} />
                                            </div>
                                            <div>
                                                <Label htmlFor={`part-space-${part.key}`} className="text-xs font-medium text-slate-700">Answer space (cm)</Label>
                                                <Input
                                                    id={`part-space-${part.key}`}
                                                    type="number"
                                                    min="0.1"
                                                    max="100"
                                                    step="0.1"
                                                    value={part.answer_space_cm}
                                                    onChange={(event) => updateParts(data.parts.map((item) => item.key === part.key ? { ...item, answer_space_cm: event.target.value } : item))}
                                                    placeholder={`Default (${estimatedSpace(part.marks)} cm)`}
                                                    className="mt-1 h-10"
                                                />
                                                <p className="mt-1 text-xs text-slate-500">Leave blank to use the paper template default (about {estimatedSpace(part.marks)} cm).</p>
                                                <FieldError id={`parts.${index}.answer_space_cm-error`} message={errors[`parts.${index}.answer_space_cm`]} />
                                            </div>
                                        </div>
                                        <details className="mt-3">
                                            <summary className="cursor-pointer text-xs font-medium text-blue-800">Suggested answer (optional)</summary>
                                            <textarea
                                                value={part.suggested_answer}
                                                onChange={(event) => updateParts(data.parts.map((item) => item.key === part.key ? { ...item, suggested_answer: event.target.value } : item))}
                                                rows={2}
                                                maxLength={50000}
                                                aria-label={`Suggested answer for part ${String.fromCharCode(97 + index)}`}
                                                className="mt-2 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                                            />
                                            <FieldError id={`parts.${index}.suggested_answer-error`} message={errors[`parts.${index}.suggested_answer`]} />
                                        </details>
                                    </div>
                                ))}
                            </div>
                            {data.parts.length > 0 && (
                                <p className="mt-3 text-sm font-medium text-slate-700">
                                    Total: {partMarksTotal.toFixed(2)} marks, {data.parts.length} parts
                                </p>
                            )}
                        </section>

                        <section aria-label="Question form actions" className="grid grid-cols-2 gap-3">
                            <Button asChild variant="outline" className="w-full">
                                <Link href={cancelHref}>Cancel</Link>
                            </Button>
                            <Button
                                type="submit"
                                disabled={processing || courseList.length === 0}
                                className="w-full"
                            >
                                {processing ? 'Saving...' : question ? 'Save revision' : 'Save as Draft'}
                            </Button>
                        </section>
                    </div>
                </form>
            </div>
        </main>
    );
}
