import { Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import { LecturerNavigation } from '@/components/lecturer/Navigation';
import { Button } from '@/components/ui/button';
import { formatMarks } from '@/lib/formatMarks';

interface PaperRow {
    id: number;
    title: string;
    status: string;
    date: string | null;
    courseCode: string | null;
    totalMarks: number;
    updatedAt: string | null;
}

interface PageProps {
    [key: string]: unknown;
    papers: PaperRow[];
    flash: { success?: string | null; error?: string | null };
}

export default function Index() {
    const { papers, flash } = usePage<PageProps>().props;
    const [visiblePapers, setVisiblePapers] = useState(papers);

    const removePaper = (paper: PaperRow) => {
        if (!window.confirm(`Delete "${paper.title}"? This cannot be undone.`)) return;
        router.delete(`/lecturer/exam-papers/${paper.id}`, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => setVisiblePapers((current) => current.filter(({ id }) => id !== paper.id)),
        });
    };

    return (
        <main className="min-h-dvh flex-1 bg-slate-100 text-slate-900">
            <LecturerNavigation />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Exam Papers</h1>
                        <p className="mt-2 text-sm leading-6 text-slate-600">Build and manage your examination papers.</p>
                    </div>
                    <Button asChild><Link href="/lecturer/exam-papers/create">New exam paper</Link></Button>
                </header>

                {flash?.success && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">{flash.success}</div>}
                {flash?.error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="alert">{flash.error}</div>}

                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <h2 className="border-b border-slate-200 px-5 py-4 text-base font-semibold text-slate-900">Your examination papers</h2>
                    {visiblePapers.length ? (
                        <ul className="divide-y divide-slate-100">
                            {visiblePapers.map((paper) => (
                                <li key={paper.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                                    <div className="min-w-0">
                                        <Link href={`/lecturer/exam-papers/${paper.id}/edit`} className="font-semibold text-blue-950 hover:text-blue-700">
                                            {paper.title}
                                        </Link>
                                        <p className="mt-1 text-sm text-slate-600">
                                            {paper.courseCode ?? 'Course unavailable'} · {paper.date ?? 'Date not set'} · {formatMarks(paper.totalMarks)} marks
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold capitalize text-blue-900">{paper.status}</span>
                                        <Button
                                            asChild
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="size-8 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                                        >
                                            <Link
                                                href={`/lecturer/exam-papers/${paper.id}/edit`}
                                                aria-label={`Edit exam paper ${paper.title}`}
                                                title="Edit exam paper"
                                            >
                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                    <path d="m15 5 4 4M4 20l4.5-1 10.7-10.7a2.12 2.12 0 0 0-3-3L5.5 16 4 20Z" />
                                                </svg>
                                            </Link>
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="size-8 rounded-md text-red-700 hover:bg-red-50 hover:text-red-800"
                                            onClick={() => removePaper(paper)}
                                            aria-label={`Delete exam paper ${paper.title}`}
                                            title="Delete exam paper"
                                        >
                                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                                                <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6" />
                                            </svg>
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="px-5 py-10 text-center text-sm text-slate-600">No exam papers yet. Create one to get started.</p>
                    )}
                </section>
            </div>
        </main>
    );
}
