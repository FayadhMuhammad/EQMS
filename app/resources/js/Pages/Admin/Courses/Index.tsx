import { router, useForm, usePage } from '@inertiajs/react';
import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { AdminNavigation } from '@/components/admin/Navigation';
import { useConfirmation } from '@/components/ConfirmationDialog';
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
    credit: number | null;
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
        from: number | null;
        to: number | null;
        total: number;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    courseFields: {
        hasDescription: boolean;
        requiresCredit: boolean;
    };
    flash: { success?: string | null; error?: string | null };
}

export default function Index() {
    const { courses, courseFields, flash } = usePage<PageProps>().props;
    const { confirm, dialog } = useConfirmation();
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

    const deleteCourse = async (course: CourseRow) => {
        const confirmed = await confirm({
            title: `Delete course ${course.code}?`,
            message: `Delete course ${course.code} — ${course.title}? Courses with linked academic data cannot be deleted.`,
            confirmLabel: 'Delete course',
            destructive: true,
        });
        if (confirmed) router.delete(`/admin/courses/${course.id}`);
    };

    return (
        <main className="workspace-page min-h-screen flex-1 bg-background text-ink">
            <AdminNavigation />
            <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
                <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--surface-shadow)]">
                    <div className="border-b border-border     px-5 py-5 sm:px-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Academic setup</p>
                                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy">Manage courses</h1>
                                <p className="mt-1 text-sm text-muted-text">Add course details here, then manage topics and CLOs from the course list.</p>
                            </div>
                        </div>
                    </div>
                    <div className="p-5 sm:p-6">
                        {flash?.error && (
                            <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">
                                {flash.error}
                            </div>
                        )}
                        {flash?.success && (
                            <div className="mb-4 rounded-lg border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">
                                {flash.success}
                            </div>
                        )}

                        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.8fr)_minmax(6rem,0.65fr)_minmax(9rem,auto)] lg:items-end">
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
                                {errors.code && <p id="course-code-error" className="mt-2 text-sm text-danger" role="alert">{errors.code}</p>}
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
                                {errors.title && <p id="course-title-error" className="mt-2 text-sm text-danger" role="alert">{errors.title}</p>}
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
                                    {errors.credit && <p id="course-credit-error" className="mt-2 text-sm text-danger" role="alert">{errors.credit}</p>}
                                </div>
                            )}

                            {courseFields.hasDescription && (
                                <div className="sm:col-span-2">
                                    <Label htmlFor="course-description">Description (optional)</Label>
                                    <textarea
                                        id="course-description"
                                        value={data.description}
                                        onChange={(event) => setData('description', event.target.value)}
                                        aria-invalid={Boolean(errors.description)}
                                        aria-describedby={errors.description ? 'course-description-error' : undefined}
                                        className="mt-2 min-h-11 w-full rounded-lg border border-input bg-surface px-3.5 py-3 text-sm text-foreground shadow-[var(--surface-shadow)] outline-none transition-[border-color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/15"
                                    />
                                    {errors.description && <p id="course-description-error" className="mt-2 text-sm text-danger" role="alert">{errors.description}</p>}
                                </div>
                            )}

                            <div className="flex items-end">
                                <Button type="submit" disabled={processing} className="w-full">
                                    {processing ? 'Saving...' : 'Create course'}
                                </Button>
                            </div>
                        </form>
                    </div>
                </section>

                <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--surface-shadow)]">
                    <div className="border-b border-border bg-background/80 px-5 py-5 sm:px-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-semibold text-ink">Course list</h2>
                                <p className="mt-1 text-sm text-muted-text">Courses available to the Question Bank.</p>
                            </div>
                            <span className="rounded-full bg-primary-tint px-3 py-1 text-sm font-semibold text-navy">{courses.total}</span>
                        </div>
                    </div>
                    <div>
                        {courses.data.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-border bg-background px-6 py-12 text-center text-sm text-muted-text">
                                No courses have been created yet.
                            </p>
                        ) : (
                            <ul className="divide-y divide-border">
                                {courses.data.map((course) => (
                                    <li key={course.id} className="flex items-start justify-between gap-4 px-5 py-4 sm:px-6">
                                        <div className="w-full min-w-0">
                                            <div className="flex min-w-0 flex-wrap items-center gap-3 sm:flex-nowrap">
                                                <p className="min-w-0 flex-1 truncate font-semibold text-navy">{course.code} — {course.title}</p>
                                                {course.credit !== null && (
                                                    <span className="shrink-0 rounded-full bg-primary-tint px-2.5 py-0.5 text-xs font-medium text-primary">
                                                        {course.credit} {course.credit === 1 ? 'credit' : 'credits'}
                                                    </span>
                                                )}
                                                <CourseActions course={course} />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="shrink-0 text-danger hover:bg-danger-bg hover:text-danger"
                                                    onClick={() => deleteCourse(course)}
                                                    aria-label={`Delete ${course.code}`}
                                                    title={`Delete ${course.code}`}
                                                >
                                                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                        <path d="M3 6h18" />
                                                        <path d="M8 6V4h8v2" />
                                                        <path d="m19 6-1 14H6L5 6" />
                                                        <path d="M10 11v5M14 11v5" />
                                                    </svg>
                                                </Button>
                                            </div>
                                            {course.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-text">{course.description}</p>}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                    {courses.total > 0 && (
                        <nav
                            aria-label="Course list pages"
                            className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/50 px-5 py-4 sm:px-6"
                        >
                            <p className="text-sm text-muted-text">
                                Showing {courses.from}–{courses.to} of {courses.total}
                            </p>
                            <div className="flex items-center gap-3">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!courses.prev_page_url}
                                    onClick={() => courses.prev_page_url && router.get(courses.prev_page_url, {}, { preserveScroll: true })}
                                >
                                    Previous
                                </Button>
                                <span className="min-w-20 text-center text-xs font-medium text-muted-text" aria-live="polite">
                                    Page {courses.current_page} of {courses.last_page}
                                </span>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!courses.next_page_url}
                                    onClick={() => courses.next_page_url && router.get(courses.next_page_url, {}, { preserveScroll: true })}
                                >
                                    Next
                                </Button>
                            </div>
                        </nav>
                    )}
                </section>
            </div>
            {dialog}
        </main>
    );
}

function CourseActions({ course }: { course: CourseRow }) {
    const { confirm, dialog } = useConfirmation();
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
            <div className="flex shrink-0 items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setActiveModal('topics')}>
                    Manage Topics
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setActiveModal('clos')}>
                    Manage CLOs
                </Button>
            </div>

            {activeModal && typeof document !== 'undefined' && createPortal(
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setActiveModal(null);
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={`course-${activeModal}-title-${course.id}`}
                        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-surface p-5 shadow-[var(--surface-shadow)] sm:p-7"
                    >
                        <div className="mb-5 flex items-start justify-between gap-4 border-b border-border pb-4">
                            <div>
                                <h3 id={`course-${activeModal}-title-${course.id}`} className="text-xl font-semibold text-ink">
                                    Manage {activeModal === 'topics' ? 'Topics' : 'CLOs'}
                                </h3>
                                <p className="mt-1 text-sm text-muted-text">{course.code} — {course.title}</p>
                            </div>
                            <Button type="button" variant="outline" onClick={() => setActiveModal(null)} aria-label="Close modal">
                                Close
                            </Button>
                        </div>

                        {activeModal === 'topics' ? (
                            <section aria-labelledby={`topics-heading-${course.id}`} className="space-y-3">
                                <h4 id={`topics-heading-${course.id}`} className="text-sm font-semibold text-ink">
                                    Topics
                                </h4>
                {course.topics.length === 0 ? (
                    <p className="text-sm text-muted-text">No topics added yet.</p>
                ) : (
                    <ul className="space-y-2">
                        {course.topics.map((topic) => (
                            <li key={topic.id} className="flex items-start justify-between gap-3 rounded-md bg-background px-3 py-2">
                                <p className="min-w-0 text-sm text-ink">
                                    <span className="font-medium">{topic.name}</span>
                                    {topic.code && <span className="ml-2 text-muted-text">({topic.code})</span>}
                                    <span className="ml-2 text-xs text-muted-text">Order {topic.sequence_order}</span>
                                </p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-8 shrink-0 border-danger px-2 text-xs text-danger hover:bg-danger-bg hover:text-danger"
                                    onClick={async () => {
                                        const confirmed = await confirm({
                                            title: `Delete topic "${topic.name}"?`,
                                            message: `Delete topic "${topic.name}"? Topics linked to questions or collaboration assignments cannot be deleted.`,
                                            confirmLabel: 'Delete topic',
                                            destructive: true,
                                        });
                                        if (confirmed) router.delete(`/admin/courses/${course.id}/topics/${topic.id}`);
                                    }}
                                    aria-label={`Delete topic ${topic.name}`}
                                >
                                    Delete
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
                <form onSubmit={addTopic} className="space-y-2 rounded-md border border-border p-3">
                    <Input
                        aria-label={`Topic name for ${course.code}`}
                        required
                        maxLength={255}
                        placeholder="Topic name"
                        value={topicForm.data.name}
                        onChange={(event) => topicForm.setData('name', event.target.value)}
                        aria-invalid={Boolean(topicForm.errors.name)}
                    />
                    {topicForm.errors.name && <p className="text-xs text-danger" role="alert">{topicForm.errors.name}</p>}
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
                        <p className="text-xs text-danger" role="alert">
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
                                <h4 id={`clos-heading-${course.id}`} className="text-sm font-semibold text-ink">
                                    CLOs
                                </h4>

                {course.clos.length === 0 ? (
                    <p className="text-sm text-muted-text">No CLOs added yet.</p>
                ) : (
                    <ul className="space-y-2">
                        {course.clos.map((clo) => (
                            <li key={clo.id} className="flex items-start justify-between gap-3 rounded-md bg-background px-3 py-2">
                                <p className="min-w-0 text-sm text-ink">
                                    <span className="font-medium">{clo.code}</span>
                                    <span className="ml-2">{clo.description}</span>
                                </p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-8 shrink-0 border-danger px-2 text-xs text-danger hover:bg-danger-bg hover:text-danger"
                                    onClick={async () => {
                                        const confirmed = await confirm({
                                            title: `Delete CLO "${clo.code}"?`,
                                            message: `Delete CLO "${clo.code}"? CLOs linked to question revisions cannot be deleted.`,
                                            confirmLabel: 'Delete CLO',
                                            destructive: true,
                                        });
                                        if (confirmed) router.delete(`/admin/courses/${course.id}/clos/${clo.id}`);
                                    }}
                                    aria-label={`Delete CLO ${clo.code}`}
                                >
                                    Delete
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
                <form onSubmit={addClo} className="space-y-2 rounded-md border border-border p-3">
                    <Input
                        aria-label={`CLO code for ${course.code}`}
                        required
                        maxLength={50}
                        placeholder="CLO code (e.g. CLO1)"
                        value={cloForm.data.code}
                        onChange={(event) => cloForm.setData('code', event.target.value)}
                        aria-invalid={Boolean(cloForm.errors.code)}
                    />
                    {cloForm.errors.code && <p className="text-xs text-danger" role="alert">{cloForm.errors.code}</p>}
                    <textarea
                        aria-label={`CLO description for ${course.code}`}
                        required
                        placeholder="CLO description"
                        value={cloForm.data.description}
                        onChange={(event) => cloForm.setData('description', event.target.value)}
                        aria-invalid={Boolean(cloForm.errors.description)}
                        className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-[var(--surface-shadow)] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-destructive"
                    />
                    {cloForm.errors.description && <p className="text-xs text-danger" role="alert">{cloForm.errors.description}</p>}
                    <Button type="submit" size="sm" disabled={cloForm.processing}>
                        {cloForm.processing ? 'Adding...' : 'Add CLO'}
                    </Button>
                </form>
                            </section>
                        )}
                    </section>
                </div>,
                document.body,
            )}
            {dialog}
        </>
    );
}
