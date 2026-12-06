import { useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { useLocale } from '@/components/LocaleContext';
import { WorkspaceNavigation } from '@/components/WorkspaceNavigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';

interface Assignment {
    id: number;
    lecturer: string;
    courseCode: string | null;
    courseTitle: string | null;
    examType: string;
    instructions: string;
    dueAt: string | null;
    status: string;
}

interface AssignmentForm {
    lecturerId: string;
    courseId: string;
    examType: string;
    instructions: string;
    dueAt: string;
}

interface PageProps {
    [key: string]: unknown;
    auth: { user: { name: string } | null };
    courses: { id: number; code: string; title: string }[];
    lecturers: { id: number; name: string }[];
    assignments: Assignment[];
    errors: Record<string, string>;
    flash: { success?: string | null; error?: string | null };
}

export default function Assignments() {
    const { auth, courses, lecturers, assignments, errors, flash } = usePage<PageProps>().props;
    const { t } = useLocale();
    const form = useForm<AssignmentForm>({
        lecturerId: '',
        courseId: '',
        examType: '',
        instructions: '',
        dueAt: '',
    });

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        form.post('/moderator/assignments', {
            onSuccess: () => form.reset('examType', 'instructions', 'dueAt'),
        });
    };

    return (
        <main className="workspace-page min-h-dvh flex-1 bg-background text-ink">
            <WorkspaceNavigation
                workspaceLabel={t('Moderator workspace')}
                roleLabel={t('Moderator')}
                userName={auth.user?.name ?? t('Moderator')}
                links={[
                    { label: t('Assign Task'), href: '/moderator/assignments', active: true, icon: 'review' },
                    { label: t('Question review'), href: '/moderator/dashboard', active: false, icon: 'questions' },
                    { label: t('Paper review'), href: '/moderator/paper-reviews', active: false, icon: 'papers' },
                ]}
            />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <header className="mb-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{t('Work allocation')}</p>
                    <h1 className="mt-1 text-3xl font-semibold tracking-tight text-navy sm:text-4xl">{t('Assigned Lecturer Tasks')}</h1>
                    <p className="mt-2 text-sm leading-6 text-muted-text">{t('Assign exam tasks to lecturers and track progress.')}</p>
                </header>

                {flash?.success && <div className="mb-4 rounded-lg border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">{flash.success}</div>}
                {flash?.error && <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">{flash.error}</div>}

                <section className="assignment-form-panel rounded-xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)]">
                    <h2 className="text-lg font-semibold text-ink">{t('Create assignment')}</h2>
                    <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
                        <Field label={t('Exam type')} id="assignment-exam-type" error={errors.examType}>
                            <Input id="assignment-exam-type" value={form.data.examType} onChange={(event) => form.setData('examType', event.target.value)} maxLength={100} placeholder={t('e.g. Final Examination')} required />
                        </Field>
                        <Field label={t('Lecturer')} id="assignment-lecturer" error={errors.lecturerId}>
                            <SelectField id="assignment-lecturer" value={form.data.lecturerId} onChange={(event) => form.setData('lecturerId', event.target.value)} required disabled={lecturers.length === 0}>
                                <option value="">{t('Select an active Lecturer')}</option>
                                {lecturers.map((lecturer) => <option key={lecturer.id} value={lecturer.id}>{lecturer.name}</option>)}
                            </SelectField>
                        </Field>
                        <Field label={t('Course')} id="assignment-course" error={errors.courseId}>
                            <SelectField id="assignment-course" value={form.data.courseId} onChange={(event) => form.setData('courseId', event.target.value)} required disabled={courses.length === 0}>
                                <option value="">{t('Select a course')}</option>
                                {courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}
                            </SelectField>
                        </Field>
                        <Field label={t('Due date (optional)')} id="assignment-due-date" error={errors.dueAt}>
                            <Input id="assignment-due-date" type="date" value={form.data.dueAt} onChange={(event) => form.setData('dueAt', event.target.value)} />
                        </Field>
                        <Field label={t('Instructions')} id="assignment-instructions" error={errors.instructions} className="sm:col-span-2">
                            <textarea
                                id="assignment-instructions"
                                value={form.data.instructions}
                                onChange={(event) => form.setData('instructions', event.target.value)}
                                maxLength={10000}
                                required
                                rows={4}
                                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink shadow-sm outline-none placeholder:text-muted-text focus-visible:ring-2 focus-visible:ring-ring"
                            />
                        </Field>
                        {lecturers.length === 0 && <p className="text-sm text-warning sm:col-span-2">{t('There are no active Lecturer accounts to assign.')}</p>}
                        {courses.length === 0 && <p className="text-sm text-warning sm:col-span-2">{t('Create a course before assigning an examination task.')}</p>}
                        <div className="sm:col-span-2">
                            <Button type="submit" disabled={form.processing || lecturers.length === 0 || courses.length === 0}>
                                {form.processing ? t('Sending…') : t('Send assignment')}
                            </Button>
                        </div>
                    </form>
                </section>

                <section className="mt-8" aria-labelledby="assignment-list-heading">
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <h2 id="assignment-list-heading" className="text-xl font-semibold text-ink">{t('All assignments')}</h2>
                            <p className="mt-1 text-sm text-muted-text">{t('Track the status of work assigned across courses.')}</p>
                        </div>
                        <span className="rounded-full border border-border bg-surface px-3 py-1 text-sm font-medium text-muted-text">{assignments.length} {t('total')}</span>
                    </div>
                    {assignments.length > 0 ? (
                        <div className="space-y-3">
                            {assignments.map((assignment) => (
                                <article key={assignment.id} className="rounded-xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)]">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <h3 className="font-semibold text-ink">{assignment.examType}</h3>
                                            <p className="mt-1 text-sm text-muted-text">{assignment.courseCode} · {assignment.courseTitle}</p>
                                            <p className="mt-1 text-sm text-muted-text">{t('Assigned to')} {assignment.lecturer}</p>
                                        </div>
                                        <span className="rounded-full bg-primary-tint px-3 py-1 text-xs font-semibold capitalize text-primary">{assignment.status.replace(/_/g, ' ')}</span>
                                    </div>
                                    {assignment.dueAt && <p className="mt-3 text-sm font-medium text-ink">{t('Due')} {assignment.dueAt}</p>}
                                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted-text">{assignment.instructions}</p>
                                </article>
                            ))}
                        </div>
                    ) : (
                        <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted-text">{t('No assigned tasks yet.')}</div>
                    )}
                </section>
            </div>
        </main>
    );
}

function Field({
    label,
    id,
    error,
    className = '',
    children,
}: {
    label: string;
    id: string;
    error?: string;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <div className={className}>
            <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">{label}</label>
            {children}
            {error && <p className="mt-1 text-sm text-danger" role="alert">{error}</p>}
        </div>
    );
}
