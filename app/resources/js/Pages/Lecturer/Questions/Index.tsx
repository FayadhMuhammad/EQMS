import { Link, router, useForm, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type SyntheticEvent } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { useConfirmation } from '@/components/ConfirmationDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { formatMarks } from '@/lib/formatMarks';

interface QuestionRow {
    id: number;
    status: string;
    updatedAt: string | null;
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
    canSubmit: boolean;
    moderationFeedback: { decision: string; comments: string | null } | null;
    course: { id: number; code: string; title: string } | null;
}

interface QuestionTypeGroup {
    name: string;
    questions: QuestionRow[];
    hasUnseenActivity: boolean;
    notificationVersion: string;
}

interface CourseQuestionGroup {
    id: number | null;
    code: string;
    title: string;
    questionGroups: QuestionTypeGroup[];
    count: number;
    hasUnseenActivity: boolean;
    notificationVersion: string;
}

interface FilterData {
    search: string;
    course_id: string;
    question_type_id: string;
    difficulty: string;
    topic_id: string;
    clo_id: string;
}

interface PaginationLink {
    url: string | null;
    label: string;
    active: boolean;
}

interface PageProps {
    [key: string]: unknown;
    auth: { user: { id: number } | null };
    questions: {
        data: QuestionRow[];
        current_page: number;
        last_page: number;
        total: number;
        links: PaginationLink[];
    };
    filters: FilterData;
    courses: { id: number; code: string }[];
    questionTypes: { id: number; name: string }[];
    difficulties: string[];
    topics: { id: number; name: string; courseId: number; courseCode: string }[];
    clos: { id: number; code: string; courseId: number; courseCode: string }[];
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

function isNotYetReviewed(status: string): boolean {
    return status === 'draft' || status === 'pending';
}

function needsFolderNotification(status: string): boolean {
    return ['draft', 'pending', 'revision_requested', 'rejected'].includes(status);
}

function getCourseFolderKey(courseGroup: Pick<CourseQuestionGroup, 'id'>): string {
    return `course:${courseGroup.id ?? 'unavailable'}`;
}

export default function Index() {
    const { auth, questions, filters, courses, questionTypes, difficulties, topics, clos, flash } = usePage<PageProps>().props;
    const { confirm, dialog } = useConfirmation();
    const { data, setData, get, processing } = useForm(filters);
    const [submittingQuestionId, setSubmittingQuestionId] = useState<number | null>(null);
    const [seenFolderNotifications, setSeenFolderNotifications] = useState<Record<string, string>>({});
    const folderViewTimers = useRef(new Map<string, number>());
    const userId = auth.user?.id ?? 0;
    const selectedCourse = courses.find((course) => String(course.id) === data.course_id);
    const visibleTopics = selectedCourse
        ? topics.filter((topic) => topic.courseId === selectedCourse.id)
        : topics;
    const visibleClos = selectedCourse
        ? clos.filter((clo) => clo.courseId === selectedCourse.id)
        : clos;
    const courseGroups = useMemo(() => questions.data.reduce<CourseQuestionGroup[]>((groups, question) => {
        const courseId = question.course?.id ?? null;
        const code = question.course?.code ?? 'Unavailable';
        const title = question.course?.title ?? 'Course unavailable';
        let courseGroup = groups.find((group) => group.id === courseId && group.code === code && group.title === title);
        if (!courseGroup) {
            courseGroup = {
                id: courseId,
                code,
                title,
                questionGroups: [],
                count: 0,
                hasUnseenActivity: false,
                notificationVersion: '',
            };
            groups.push(courseGroup);
        }

        const typeName = question.questionType || 'Uncategorized type';
        let typeGroup = courseGroup.questionGroups.find((group) => group.name === typeName);
        if (!typeGroup) {
            typeGroup = { name: typeName, questions: [], hasUnseenActivity: false, notificationVersion: '' };
            courseGroup.questionGroups.push(typeGroup);
        }
        typeGroup.questions.push(question);
        courseGroup.count += 1;
        if (needsFolderNotification(question.status)) {
            const activityVersion = `${question.id}:${question.status}:${question.updatedAt ?? ''}`;
            typeGroup.hasUnseenActivity = true;
            courseGroup.hasUnseenActivity = true;
            typeGroup.notificationVersion = `${typeGroup.notificationVersion}|${activityVersion}`;
            courseGroup.notificationVersion = `${courseGroup.notificationVersion}|${activityVersion}`;
        }

        return groups;
    }, []), [questions.data]);

    useEffect(() => {
        const seen: Record<string, string> = {};
        const loadSeenVersion = (folderKey: string) => {
            const version = window.localStorage.getItem(`eqms-question-folder-seen:${userId}:${folderKey}`);
            if (version) seen[folderKey] = version;
        };

        courseGroups.forEach((courseGroup) => {
            const courseFolderKey = getCourseFolderKey(courseGroup);
            loadSeenVersion(courseFolderKey);
            courseGroup.questionGroups.forEach((typeGroup) => {
                loadSeenVersion(`${courseFolderKey}:type:${typeGroup.name}`);
            });
        });
        setSeenFolderNotifications(seen);
    }, [courseGroups, userId]);

    useEffect(() => () => {
        folderViewTimers.current.forEach((timer) => window.clearTimeout(timer));
    }, []);

    const handleFolderToggle = (
        event: SyntheticEvent<HTMLDetailsElement>,
        folderKey: string,
        notificationVersion: string,
    ) => {
        const isOpen = event.currentTarget.open;
        const existingTimer = folderViewTimers.current.get(folderKey);
        if (existingTimer !== undefined) {
            window.clearTimeout(existingTimer);
            folderViewTimers.current.delete(folderKey);
        }
        if (!isOpen || !notificationVersion) return;

        const timer = window.setTimeout(() => {
            window.localStorage.setItem(
                `eqms-question-folder-seen:${userId}:${folderKey}`,
                notificationVersion,
            );
            setSeenFolderNotifications((current) => ({ ...current, [folderKey]: notificationVersion }));
            folderViewTimers.current.delete(folderKey);
        }, 1600);
        folderViewTimers.current.set(folderKey, timer);
    };

    const search = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        get('/lecturer/questions', { preserveState: true, preserveScroll: true });
    };

    const deleteQuestion = async (question: QuestionRow) => {
        const questionNumber = question.questionNumber ?? `#${question.id}`;
        const isUsedInPaper = question.paperCount > 0;
        const confirmed = await confirm({
            title: isUsedInPaper ? 'Remove question from the bank?' : 'Delete question?',
            message: isUsedInPaper
                ? `Remove question ${questionNumber} from the bank? Existing examination papers will keep their saved question revision.`
                : `Delete question ${questionNumber}? This cannot be undone.`,
            confirmLabel: isUsedInPaper ? 'Remove from bank' : 'Delete question',
            destructive: true,
        });
        if (!confirmed) return;

        router.delete(`/lecturer/questions/${question.id}`, { preserveScroll: true });
    };

    const submitQuestion = async (question: QuestionRow) => {
        const isResubmission = question.status === 'revision_requested' || question.status === 'rejected';
        const confirmed = await confirm({
            title: isResubmission ? 'Resubmit question for review?' : 'Submit question for review?',
            message: 'The moderator will review this saved question. You will not be able to edit it while it is under review.',
            confirmLabel: isResubmission ? 'Resubmit question' : 'Submit question',
        });
        if (!confirmed) return;

        router.post(`/lecturer/questions/${question.id}/submit`, {}, {
            preserveScroll: true,
            onStart: () => setSubmittingQuestionId(question.id),
            onFinish: () => setSubmittingQuestionId(null),
        });
    };

    return (
        <main className="workspace-page flex-1 bg-background text-ink">
            <LecturerNavigation />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight text-navy sm:text-4xl">Question bank</h1>
                        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-text">
                            Browse questions across the Question Bank.
                        </p>
                    </div>
                    <Button asChild>
                        <Link href="/lecturer/questions/create">+ New question</Link>
                    </Button>
                </header>

                {flash?.success && (
                    <div className="mb-4 rounded-lg border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">
                        {flash.success}
                    </div>
                )}
                {flash?.error && (
                    <div className="mb-4 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">
                        {flash.error}
                    </div>
                )}

                <form onSubmit={search} className="rounded-xl border border-border bg-surface p-4 shadow-[var(--surface-shadow)] sm:p-5">
                    <div className="grid gap-4">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="min-w-0 sm:col-span-2">
                                <label htmlFor="question-search" className="text-xs font-medium text-ink">Search questions</label>
                                <Input
                                    id="question-search"
                                    value={data.search}
                                    onChange={(event) => setData('search', event.target.value)}
                                    placeholder="Search question text, course, or lecturer"
                                    className="mt-1 h-10"
                                />
                            </div>
                            <div className="min-w-0">
                                <label htmlFor="question-topic" className="text-xs font-medium text-ink">Topic</label>
                                <SelectField
                                    id="question-topic"
                                    containerClassName="mt-1"
                                    className="h-10 px-2.5 pr-8 text-sm"
                                    value={data.topic_id}
                                    disabled={Boolean(selectedCourse) && visibleTopics.length === 0}
                                    onChange={(event) => setData('topic_id', event.target.value)}
                                >
                                    <option value="">{selectedCourse && visibleTopics.length === 0 ? 'No topics for this course' : 'All topics'}</option>
                                    {visibleTopics.map((topic) => <option key={topic.id} value={topic.id}>{selectedCourse ? topic.name : `${topic.courseCode}: ${topic.name}`}</option>)}
                                </SelectField>
                            </div>
                            <div className="min-w-0">
                                <label htmlFor="question-type" className="text-xs font-medium text-ink">Question type</label>
                                <SelectField id="question-type" containerClassName="mt-1" className="h-10 px-2.5 pr-8 text-sm" value={data.question_type_id} onChange={(event) => setData('question_type_id', event.target.value)}>
                                    <option value="">All types</option>
                                    {questionTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                                </SelectField>
                            </div>
                            <div className="min-w-0 sm:col-span-2">
                                <label htmlFor="question-course" className="text-xs font-medium text-ink">Course</label>
                                <SelectField
                                    id="question-course"
                                    containerClassName="mt-1"
                                    className="h-10 px-2.5 pr-8 text-sm"
                                    value={data.course_id}
                                    onChange={(event) => setData((current) => ({
                                        ...current,
                                        course_id: event.target.value,
                                        topic_id: '',
                                        clo_id: '',
                                    }))}
                                >
                                    <option value="">All courses</option>
                                    {courses.map((course) => <option key={course.id} value={course.id}>{course.code}</option>)}
                                </SelectField>
                            </div>
                            <div className="min-w-0">
                                <label htmlFor="question-difficulty" className="text-xs font-medium text-ink">Difficulty</label>
                                <SelectField id="question-difficulty" containerClassName="mt-1" className="h-10 px-2.5 pr-8 text-sm" value={data.difficulty} onChange={(event) => setData('difficulty', event.target.value)}>
                                    <option value="">All levels</option>
                                    {difficulties.map((difficulty) => <option key={difficulty} value={difficulty}>{difficulty}</option>)}
                                </SelectField>
                            </div>
                            <div className="min-w-0 lg:col-start-4">
                                <label htmlFor="question-clo" className="text-xs font-medium text-ink">CLO</label>
                                <SelectField
                                    id="question-clo"
                                    containerClassName="mt-1"
                                    className="h-10 px-2.5 pr-8 text-sm"
                                    value={data.clo_id}
                                    disabled={Boolean(selectedCourse) && visibleClos.length === 0}
                                    onChange={(event) => setData('clo_id', event.target.value)}
                                >
                                    <option value="">{selectedCourse && visibleClos.length === 0 ? 'No CLOs for this course' : 'All CLOs'}</option>
                                    {visibleClos.map((clo) => <option key={clo.id} value={clo.id}>{selectedCourse ? clo.code : `${clo.courseCode}: ${clo.code}`}</option>)}
                                </SelectField>
                            </div>
                        </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3">
                        <div className="flex items-center gap-4">
                            <Link href="/lecturer/questions" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                                Reset filters
                            </Link>
                            <Button type="submit" size="sm" disabled={processing}>
                                {processing ? 'Searching…' : 'Apply filters'}
                            </Button>
                        </div>
                    </div>
                </form>

                <section aria-label="Questions" className="no-card-lift mt-5 overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--surface-shadow)]">
                    {questions.data.length === 0 ? (
                        <div className="px-4 py-14 text-center sm:px-6">
                            <h2 className="text-lg font-semibold text-ink">No questions found</h2>
                            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-text">Adjust your filters or create a new question.</p>
                        </div>
                    ) : (
                        <div className="space-y-3 p-3 sm:p-4">
                            {courseGroups.map((courseGroup) => (
                                <details
                                    key={`${courseGroup.id ?? 'unknown'}-${courseGroup.code}-${courseGroup.title}`}
                                    className="group/course overflow-hidden rounded-lg border border-border bg-surface"
                                    onToggle={(event) => handleFolderToggle(event, getCourseFolderKey(courseGroup), courseGroup.notificationVersion)}
                                >
                                    <summary className="flex cursor-pointer list-none items-center gap-3 bg-background px-4 py-3 hover:bg-background [&::-webkit-details-marker]:hidden">
                                        {courseGroup.hasUnseenActivity && seenFolderNotifications[getCourseFolderKey(courseGroup)] !== courseGroup.notificationVersion && (
                                            <span
                                                role="img"
                                                aria-label="Contains question activity you have not viewed"
                                                title="Contains question activity you have not viewed"
                                                className="size-2.5 shrink-0 rounded-full bg-danger ring-2 ring-background"
                                            />
                                        )}
                                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5 shrink-0 text-primary">
                                            <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H10l2 2h7.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" />
                                        </svg>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate font-semibold text-ink">{courseGroup.code} · {courseGroup.title}</span>
                                            <span className="mt-0.5 block text-xs text-muted-text">{courseGroup.count} {courseGroup.count === 1 ? 'question' : 'questions'}</span>
                                        </span>
                                        <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-4 shrink-0 text-muted-text transition-transform group-open/course:rotate-180">
                                            <path fillRule="evenodd" d="M5.22 7.47a.75.75 0 0 1 1.06 0L10 11.19l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 8.53a.75.75 0 0 1 0-1.06" clipRule="evenodd" />
                                        </svg>
                                    </summary>
                                    <div className="space-y-2 border-t border-border p-3 sm:p-4">
                                        {courseGroup.questionGroups.map((typeGroup) => (
                                            <details
                                                key={typeGroup.name}
                                                className="group/type overflow-hidden rounded-md border border-border"
                                                onToggle={(event) => handleFolderToggle(event, `${getCourseFolderKey(courseGroup)}:type:${typeGroup.name}`, typeGroup.notificationVersion)}
                                            >
                                                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 hover:bg-primary-tint/60 [&::-webkit-details-marker]:hidden">
                                                    {typeGroup.hasUnseenActivity && seenFolderNotifications[`${getCourseFolderKey(courseGroup)}:type:${typeGroup.name}`] !== typeGroup.notificationVersion && (
                                                        <span
                                                            role="img"
                                                            aria-label="Contains question activity you have not viewed"
                                                            title="Contains question activity you have not viewed"
                                                            className="size-2.5 shrink-0 rounded-full bg-danger ring-2 ring-background"
                                                        />
                                                    )}
                                                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0 text-primary">
                                                        <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10l2 2h6.5A1.5 1.5 0 0 1 20 7.5v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z" />
                                                    </svg>
                                                    <span className="flex-1 text-sm font-medium text-ink">{typeGroup.name}</span>
                                                    <span className="text-xs text-muted-text">{typeGroup.questions.length}</span>
                                                    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-4 shrink-0 text-muted-text transition-transform group-open/type:rotate-180">
                                                        <path fillRule="evenodd" d="M5.22 7.47a.75.75 0 0 1 1.06 0L10 11.19l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 8.53a.75.75 0 0 1 0-1.06" clipRule="evenodd" />
                                                    </svg>
                                                </summary>
                                                <div className="overflow-x-auto border-t border-border">
                                                    <table className="w-full min-w-[980px] table-fixed border-collapse text-left text-sm lg:min-w-0">
                                                        <caption className="sr-only">{courseGroup.code} {typeGroup.name} questions</caption>
                                                        <thead className="bg-background text-xs font-semibold text-muted-text">
                                                            <tr>
                                                                <th scope="col" className="w-[27%] px-2.5 py-3">Question</th>
                                                                <th scope="col" className="w-16 px-2.5 py-3">Marks</th>
                                                                <th scope="col" className="w-24 px-2.5 py-3">Difficulty</th>
                                                                <th scope="col" className="w-[18%] px-2.5 py-3">Topic</th>
                                                                <th scope="col" className="w-20 px-2.5 py-3">CLO</th>
                                                                <th scope="col" className="w-24 px-2.5 py-3">Owner</th>
                                                                <th scope="col" className="w-40 px-2 py-3">Actions</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-border">
                                                            {typeGroup.questions.map((question) => (
                                                                <tr key={question.id} className="align-top hover:bg-background/70">
                                                                    <td className="break-words px-2.5 py-3.5">
                                                                        <div className="flex items-start gap-1.5">
                                                                            {isNotYetReviewed(question.status) && (
                                                                                <span
                                                                                    role="img"
                                                                                    aria-label={question.status === 'draft' ? 'Not submitted for review' : 'Awaiting moderator review'}
                                                                                    title={question.status === 'draft' ? 'Not submitted for review' : 'Awaiting moderator review'}
                                                                                    className="mt-1.5 size-2 shrink-0 rounded-full bg-danger"
                                                                                />
                                                                            )}
                                                                            <div className="min-w-0 flex-1">
                                                                                <Link href={`/lecturer/questions/${question.id}`} className="line-clamp-4 font-medium leading-5 text-ink hover:text-primary hover:underline">
                                                                                    {summarizePrompt(question.prompt) || `Question #${question.id}`}
                                                                                </Link>
                                                                                <p className="mt-1 text-xs text-muted-text">{question.status.replace(/_/g, ' ')}</p>
                                                                                {question.moderationFeedback?.comments && (
                                                                                    <p className="mt-1 line-clamp-2 text-xs text-warning">
                                                                                        Moderator: {question.moderationFeedback.comments}
                                                                                    </p>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    </td>
                                                                    <td className="whitespace-nowrap px-2.5 py-3.5 text-ink">{formatMarks(question.marks) || '—'}</td>
                                                                    <td className="whitespace-nowrap px-2.5 py-3.5">
                                                                        {question.difficulty ? (
                                                                            <span className="rounded-full bg-primary-tint px-2.5 py-1 text-xs font-medium text-primary">{question.difficulty}</span>
                                                                        ) : <span className="text-muted-text">—</span>}
                                                                    </td>
                                                                    <td className="break-words px-2.5 py-3.5 text-ink">{question.topic || <span className="text-muted-text">—</span>}</td>
                                                                    <td className="break-words px-2.5 py-3.5 text-ink">{question.clo || <span className="text-muted-text">—</span>}</td>
                                                                    <td className="break-words px-2.5 py-3.5 text-ink">{question.isOwner ? 'You' : question.owner ?? 'Lecturer'}</td>
                                                                    <td className="whitespace-nowrap px-2 py-3.5">
                                                                        <div className="flex items-center gap-1 whitespace-nowrap">
                                                                            {question.canEdit && (
                                                                                <Button asChild variant="ghost" size="icon" className="size-7 rounded-md text-muted-text hover:bg-background hover:text-ink">
                                                                                    <Link href={`/lecturer/questions/${question.id}/edit`} aria-label={`Edit question ${question.questionNumber || question.id}`} title="Edit question">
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
                                                                                    className="size-7 rounded-md text-danger hover:bg-danger-bg hover:text-danger disabled:cursor-not-allowed disabled:opacity-100 disabled:text-danger"
                                                                                    title={question.paperCount > 0 ? `Remove from bank; saved revisions in ${question.paperCount} paper${question.paperCount === 1 ? '' : 's'} are preserved` : 'Delete question'}
                                                                                    aria-label={`Delete question ${question.questionNumber || question.id}`}
                                                                                    onClick={() => deleteQuestion(question)}
                                                                                >
                                                                                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                                                        <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6" />
                                                                                    </svg>
                                                                                </Button>
                                                                            )}
                                                                            {question.canSubmit && (
                                                                            <Button
                                                                                type="button"
                                                                                variant="outline"
                                                                                size="sm"
                                                                                className={`!min-h-0 h-6 rounded-md px-1.5 text-[10px] font-semibold shadow-none hover:shadow-none ${
                                                                                    question.status === 'revision_requested' || question.status === 'rejected'
                                                                                        ? 'border-warning/50 bg-warning-bg text-warning hover:border-warning hover:bg-warning hover:text-white'
                                                                                        : 'border-primary/40 bg-primary-tint text-primary hover:bg-primary hover:text-white'
                                                                                }`}
                                                                                disabled={submittingQuestionId === question.id}
                                                                                aria-label={question.status === 'revision_requested' || question.status === 'rejected' ? 'Resubmit question for review' : 'Submit question for review'}
                                                                                title={question.status === 'revision_requested' || question.status === 'rejected' ? 'Resubmit question for review' : 'Submit question for review'}
                                                                                onClick={() => submitQuestion(question)}
                                                                            >
                                                                                {submittingQuestionId === question.id ? 'Sending…' : question.status === 'revision_requested' || question.status === 'rejected' ? (
                                                                                    <>
                                                                                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-3">
                                                                                            <path d="M20 7v5h-5" />
                                                                                            <path d="M20 12a8 8 0 1 0 2.34 5.66" />
                                                                                        </svg>
                                                                                        Resubmit
                                                                                    </>
                                                                                ) : 'Submit for review'}
                                                                            </Button>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </details>
                                        ))}
                                    </div>
                                </details>
                            ))}
                        </div>
                    )}
                </section>

                {questions.last_page > 1 && (
                    <nav aria-label="Question Bank pages" className="mt-5 flex flex-wrap justify-center gap-2">
                        {questions.links.map((link, index) => {
                            const className = `rounded-md border px-3 py-2 text-sm ${
                                link.active
                                    ? 'border-primary bg-primary-tint text-navy'
                                    : link.url
                                        ? 'border-border bg-surface text-ink hover:bg-background'
                                        : 'cursor-not-allowed border-border bg-background text-muted-text'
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
                <p className="mt-4 text-center text-xs text-muted-text">
                    Showing {questions.data.length} of {questions.total} questions
                </p>
            </div>
            {dialog}
        </main>
    );
}
