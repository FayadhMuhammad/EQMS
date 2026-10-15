import { router, useForm, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { AdminNavigation } from '@/components/admin/Navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface TopicRow {
    id: number;
    code: string | null;
    name: string;
    sequence_order: number;
}

interface CloRow {
    id: number;
    code: string;
    description: string;
}

interface CourseRow {
    id: number;
    code: string;
    title: string;
    description: string | null;
    topics: TopicRow[];
    clos: CloRow[];
}

interface PageProps {
    [key: string]: unknown;
    courses: {
        data: CourseRow[];
        current_page: number;
        last_page: number;
        total: number;
    };
    courseFields: {
        hasDescription: boolean;
        requiresCredit: boolean;
    };
    flash: { success?: string | null; error?: string | null };
}

export default function Index() {
    const { courses, courseFields, flash } = usePage<PageProps>().props;
    const { data, setData, post, processing, errors, reset } = useForm({
        code: '',
        title: '',
        description: '',
        credit: '',
    });

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post('/admin/courses', { onSuccess: () => reset() });
    };

    const deleteCourse = (course: CourseRow) => {
        if (window.confirm(`Delete course ${course.code} — ${course.title}? Courses with linked academic data cannot be deleted.`)) {
            router.delete(`/admin/courses/${course.id}`);
        }
    };

    return (
        <main className="flex-1 bg-slate-100 text-slate-900">
            <AdminNavigation />
            <div className="mx-auto grid max-w-7xl items-stretch gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
                <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-800">Academic setup</p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Manage courses</h1>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                        Create courses for the EQMS Question Bank.
                    </p>

                    {flash?.error && (
                        <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="alert">
                            {flash.error}
                        </div>
                    )}
                    {flash?.success && (
                        <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
                            {flash.success}
                        </div>
                    )}

                    <form onSubmit={submit} className="mt-6 flex flex-1 flex-col space-y-5">
                        <div>
                            <Label htmlFor="course-code">Course Code</Label>
                            <Input
                                id="course-code"
                                required
                                maxLength={50}
                                value={data.code}
                                onChange={(event) => setData('code', event.target.value)}
                                aria-invalid={Boolean(errors.code)}
                                aria-describedby={errors.code ? 'course-code-error' : undefined}
                                className="mt-2"
                            />
                            {errors.code && <p id="course-code-error" className="mt-2 text-sm text-red-700" role="alert">{errors.code}</p>}
                        </div>

                        <div>
                            <Label htmlFor="course-title">Course Name</Label>
                            <Input
                                id="course-title"
                                required
                                maxLength={255}
                                value={data.title}
                                onChange={(event) => setData('title', event.target.value)}
                                aria-invalid={Boolean(errors.title)}
                                aria-describedby={errors.title ? 'course-title-error' : undefined}
                                className="mt-2"
                            />
                            {errors.title && <p id="course-title-error" className="mt-2 text-sm text-red-700" role="alert">{errors.title}</p>}
                        </div>

                        {courseFields.requiresCredit && (
                            <div>
                                <Label htmlFor="course-credit">Credits</Label>
                                <Input
                                    id="course-credit"
                                    type="number"
                                    min={1}
                                    max={99}
                                    required
                                    value={data.credit}
                                    onChange={(event) => setData('credit', event.target.value)}
                                    aria-invalid={Boolean(errors.credit)}
                                    aria-describedby={errors.credit ? 'course-credit-error' : undefined}
                                    className="mt-2"
                                />
                                {errors.credit && <p id="course-credit-error" className="mt-2 text-sm text-red-700" role="alert">{errors.credit}</p>}
                            </div>
                        )}

                        {courseFields.hasDescription && <div>
                            <Label htmlFor="course-description">Description (optional)</Label>
                            <textarea
                                id="course-description"
                                value={data.description}
                                onChange={(event) => setData('description', event.target.value)}
                                aria-invalid={Boolean(errors.description)}
                                aria-describedby={errors.description ? 'course-description-error' : undefined}
                                className="mt-2 min-h-28 w-full rounded-lg border border-input bg-white px-3.5 py-3 text-sm text-foreground shadow-sm outline-none transition-[border-color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/15"
                            />
                            {errors.description && <p id="course-description-error" className="mt-2 text-sm text-red-700" role="alert">{errors.description}</p>}
                        </div>}

                        <Button type="submit" disabled={processing} className="mt-auto w-full">
                            {processing ? 'Saving...' : 'Create course'}
                        </Button>
                    </form>

                </section>

                <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-5 sm:px-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-950">Course list</h2>
                                <p className="mt-1 text-sm text-slate-600">Courses available to the Question Bank.</p>
                            </div>
                            <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-950">{courses.total}</span>
                        </div>
                    </div>
                    <div className="p-4 sm:p-5">
                        {courses.data.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center text-sm text-slate-600">
                                No courses have been created yet.
                            </p>
                        ) : (
                            <ul className="space-y-3">
                                {courses.data.map((course) => (
                                    <li key={course.id} className="flex items-start justify-between gap-4 rounded-lg border border-blue-100 bg-white px-4 py-4 shadow-sm sm:px-5">
                                        <div className="w-full min-w-0">
                                            <div className="flex items-start justify-between gap-4">
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-blue-950">{course.code} — {course.title}</p>
                                                    {course.description && (
                                                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{course.description}</p>
                                                    )}
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    className="shrink-0 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                                                    onClick={() => deleteCourse(course)}
                                                    aria-label={`Delete ${course.code}`}
                                                >
                                                    Delete
                                                </Button>
                                            </div>
                                            <CourseActions course={course} />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </section>
            </div>
        </main>
    );
}

function CourseActions({ course }: { course: CourseRow }) {
    const [activeModal, setActiveModal] = useState<'topics' | 'clos' | null>(null);
    const topicForm = useForm({
        code: '',
        name: '',
        sequence_order: '',
    });
    const cloForm = useForm({
        code: '',
        description: '',
    });

    const addTopic = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        topicForm.post(`/admin/courses/${course.id}/topics`, {
            onSuccess: () => topicForm.reset(),
        });
    };

    const addClo = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        cloForm.post(`/admin/courses/${course.id}/clos`, {
            onSuccess: () => cloForm.reset(),
        });
    };

    useEffect(() => {
        if (!activeModal) return;

        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setActiveModal(null);
        };
        window.addEventListener('keydown', closeOnEscape);

        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [activeModal]);

    return (
        <>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                <Button type="button" variant="outline" onClick={() => setActiveModal('topics')}>
                    Manage Topics <span className="ml-1 text-slate-500">({course.topics.length})</span>
                </Button>
                <Button type="button" variant="outline" onClick={() => setActiveModal('clos')}>
                    Manage CLOs <span className="ml-1 text-slate-500">({course.clos.length})</span>
                </Button>
            </div>

            {activeModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setActiveModal(null);
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={`course-${activeModal}-title-${course.id}`}
                        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-5 shadow-2xl sm:p-7"
                    >
                        <div className="mb-5 flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                            <div>
                                <h3 id={`course-${activeModal}-title-${course.id}`} className="text-xl font-semibold text-slate-950">
                                    Manage {activeModal === 'topics' ? 'Topics' : 'CLOs'}
                                </h3>
                                <p className="mt-1 text-sm text-slate-600">{course.code} — {course.title}</p>
                            </div>
                            <Button type="button" variant="outline" onClick={() => setActiveModal(null)} aria-label="Close modal">
                                Close
                            </Button>
                        </div>

                        {activeModal === 'topics' ? (
                            <section aria-labelledby={`topics-heading-${course.id}`} className="space-y-3">
                                <h4 id={`topics-heading-${course.id}`} className="text-sm font-semibold text-slate-900">
                                    Topics ({course.topics.length})
                                </h4>
                {course.topics.length === 0 ? (
                    <p className="text-sm text-slate-500">No topics added yet.</p>
                ) : (
                    <ul className="space-y-2">
                        {course.topics.map((topic) => (
                            <li key={topic.id} className="flex items-start justify-between gap-3 rounded-md bg-slate-50 px-3 py-2">
                                <p className="min-w-0 text-sm text-slate-700">
                                    <span className="font-medium">{topic.name}</span>
                                    {topic.code && <span className="ml-2 text-slate-500">({topic.code})</span>}
                                    <span className="ml-2 text-xs text-slate-500">Order {topic.sequence_order}</span>
                                </p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-8 shrink-0 border-red-200 px-2 text-xs text-red-700 hover:bg-red-50 hover:text-red-800"
                                    onClick={() => {
                                        if (window.confirm(`Delete topic "${topic.name}"? Topics linked to questions or collaboration assignments cannot be deleted.`)) {
                                            router.delete(`/admin/courses/${course.id}/topics/${topic.id}`);
                                        }
                                    }}
                                    aria-label={`Delete topic ${topic.name}`}
                                >
                                    Delete
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
                <form onSubmit={addTopic} className="space-y-2 rounded-md border border-slate-200 p-3">
                    <Input
                        aria-label={`Topic name for ${course.code}`}
                        required
                        maxLength={255}
                        placeholder="Topic name"
                        value={topicForm.data.name}
                        onChange={(event) => topicForm.setData('name', event.target.value)}
                        aria-invalid={Boolean(topicForm.errors.name)}
                    />
                    {topicForm.errors.name && <p className="text-xs text-red-700" role="alert">{topicForm.errors.name}</p>}
                    <div className="grid grid-cols-2 gap-2">
                        <Input
                            aria-label={`Topic code for ${course.code}`}
                            maxLength={50}
                            placeholder="Code (optional)"
                            value={topicForm.data.code}
                            onChange={(event) => topicForm.setData('code', event.target.value)}
                            aria-invalid={Boolean(topicForm.errors.code)}
                        />
                        <Input
                            aria-label={`Topic order for ${course.code}`}
                            type="number"
                            min={0}
                            placeholder="Order (auto)"
                            value={topicForm.data.sequence_order}
                            onChange={(event) => topicForm.setData('sequence_order', event.target.value)}
                            aria-invalid={Boolean(topicForm.errors.sequence_order)}
                        />
                    </div>
                    {(topicForm.errors.code || topicForm.errors.sequence_order) && (
                        <p className="text-xs text-red-700" role="alert">
                            {topicForm.errors.code || topicForm.errors.sequence_order}
                        </p>
                    )}
                    <Button type="submit" size="sm" disabled={topicForm.processing}>
                        {topicForm.processing ? 'Adding...' : 'Add topic'}
                    </Button>
                </form>
                            </section>
                        ) : (
                            <section aria-labelledby={`clos-heading-${course.id}`} className="space-y-3">
                                <h4 id={`clos-heading-${course.id}`} className="text-sm font-semibold text-slate-900">
                                    CLOs ({course.clos.length})
                                </h4>

                {course.clos.length === 0 ? (
                    <p className="text-sm text-slate-500">No CLOs added yet.</p>
                ) : (
                    <ul className="space-y-2">
                        {course.clos.map((clo) => (
                            <li key={clo.id} className="flex items-start justify-between gap-3 rounded-md bg-slate-50 px-3 py-2">
                                <p className="min-w-0 text-sm text-slate-700">
                                    <span className="font-medium">{clo.code}</span>
                                    <span className="ml-2">{clo.description}</span>
                                </p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-8 shrink-0 border-red-200 px-2 text-xs text-red-700 hover:bg-red-50 hover:text-red-800"
                                    onClick={() => {
                                        if (window.confirm(`Delete CLO "${clo.code}"? CLOs linked to question revisions cannot be deleted.`)) {
                                            router.delete(`/admin/courses/${course.id}/clos/${clo.id}`);
                                        }
                                    }}
                                    aria-label={`Delete CLO ${clo.code}`}
                                >
                                    Delete
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
                <form onSubmit={addClo} className="space-y-2 rounded-md border border-slate-200 p-3">
                    <Input
                        aria-label={`CLO code for ${course.code}`}
                        required
                        maxLength={50}
                        placeholder="CLO code (e.g. CLO1)"
                        value={cloForm.data.code}
                        onChange={(event) => cloForm.setData('code', event.target.value)}
                        aria-invalid={Boolean(cloForm.errors.code)}
                    />
                    {cloForm.errors.code && <p className="text-xs text-red-700" role="alert">{cloForm.errors.code}</p>}
                    <textarea
                        aria-label={`CLO description for ${course.code}`}
                        required
                        placeholder="CLO description"
                        value={cloForm.data.description}
                        onChange={(event) => cloForm.setData('description', event.target.value)}
                        aria-invalid={Boolean(cloForm.errors.description)}
                        className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-destructive"
                    />
                    {cloForm.errors.description && <p className="text-xs text-red-700" role="alert">{cloForm.errors.description}</p>}
                    <Button type="submit" size="sm" disabled={cloForm.processing}>
                        {cloForm.processing ? 'Adding...' : 'Add CLO'}
                    </Button>
                </form>
                            </section>
                        )}
                    </section>
                </div>
            )}
        </>
    );
}
