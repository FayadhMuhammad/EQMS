import { router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { AdminNavigation } from '@/components/admin/Navigation';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';

interface Paper {
    id: number;
    courseCode: string | null;
    courseTitle: string | null;
    title: string;
    creator: string | null;
    templateName: string | null;
    templateVersion: number | null;
    examinationDate: string | null;
    status: string;
    lastGeneratedAt: string | null;
    pdfPreviewUrl: string | null;
    pdfDownloadUrl: string | null;
}

interface Lecturer {
    id: number;
    name: string;
}

interface Paginator<T> {
    data: T[];
    current_page: number;
    last_page: number;
    from: number | null;
    to: number | null;
    total: number;
    prev_page_url: string | null;
    next_page_url: string | null;
}

interface PageProps {
    [key: string]: unknown;
    papers: Paginator<Paper>;
    lecturers: Lecturer[];
    filters: { q: string; lecturer_id: number | null };
}

function formatDate(value: string | null): string {
    if (!value) return '—';
    return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        .format(new Date(value));
}

function formatStatus(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function pdfProxyUrl(url: string): string {
    const pdf = new URL(url, 'http://localhost');

    return `/api/laravel${pdf.pathname}${pdf.search}${pdf.hash}`;
}

export default function Index() {
    const { papers, lecturers, filters } = usePage<PageProps>().props;
    const [query, setQuery] = useState(filters.q);
    const [lecturerId, setLecturerId] = useState(filters.lecturer_id ? String(filters.lecturer_id) : '');

    useEffect(() => {
        setQuery(filters.q);
        setLecturerId(filters.lecturer_id ? String(filters.lecturer_id) : '');
    }, [filters.q, filters.lecturer_id]);

    const submitFilters = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        router.get('/admin/papers', {
            q: query || undefined,
            lecturer_id: lecturerId || undefined,
        }, { preserveState: true, replace: true });
    };

    return (
        <main className="workspace-page min-h-dvh bg-background text-ink">
            <AdminNavigation />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <section className="eqms-sidebar-surface rounded-2xl px-6 py-7 shadow-[var(--surface-shadow)] sm:px-8">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-surface/80">Administrator workspace</p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Examination papers</h1>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-surface">
                        Only successfully generated lecturer papers using a saved system template are listed here.
                    </p>
                </section>

                <form onSubmit={submitFilters} className="mt-6 rounded-xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)] sm:p-6">
                    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_15rem_auto] md:items-end">
                        <label className="block text-sm font-medium text-ink" htmlFor="paper-search">
                            Search
                            <Input
                                id="paper-search"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder="Course code, course name, title, or lecturer"
                                className="mt-1"
                            />
                        </label>
                        <label className="block text-sm font-medium text-ink" htmlFor="paper-lecturer">
                            Lecturer
                            <SelectField id="paper-lecturer" value={lecturerId} onChange={(event) => setLecturerId(event.target.value)} className="mt-1">
                                <option value="">All lecturers</option>
                                {lecturers.map((lecturer) => <option key={lecturer.id} value={lecturer.id}>{lecturer.name}</option>)}
                            </SelectField>
                        </label>
                        <button type="submit" className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-surface transition hover:bg-primary-hover">
                            Search
                        </button>
                    </div>
                </form>

                <section className="mt-6 overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--surface-shadow)]">
                    <div className="border-b border-border px-5 py-4 sm:px-6">
                        <h2 className="text-lg font-semibold text-ink">Generated lecturer papers</h2>
                    </div>
                    {papers.data.length === 0 ? (
                        <p className="px-5 py-12 text-center text-sm text-muted-text sm:px-6">
                            {papers.total === 0 && !filters.q && !filters.lecturer_id
                                ? 'No system-linked lecturer papers have been generated yet.'
                                : 'No papers match your search.'}
                        </p>
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <table className="min-w-[1200px] w-full text-left text-sm">
                                    <thead className="bg-background text-xs uppercase tracking-wide text-muted-text">
                                        <tr>
                                            <th className="px-5 py-3 font-semibold">Course</th>
                                            <th className="px-5 py-3 font-semibold">Examination</th>
                                            <th className="px-5 py-3 font-semibold">Lecturer</th>
                                            <th className="px-5 py-3 font-semibold">Template</th>
                                            <th className="px-5 py-3 font-semibold">Date</th>
                                            <th className="px-5 py-3 font-semibold">Status</th>
                                            <th className="px-5 py-3 font-semibold">Last generated</th>
                                            <th className="px-5 py-3 font-semibold">PDF</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {papers.data.map((paper) => (
                                            <tr key={paper.id} className="text-ink">
                                                <td className="px-5 py-4">
                                                    <div className="font-semibold text-ink">{paper.courseCode || '—'}</div>
                                                    <div className="mt-1 text-xs text-muted-text">{paper.courseTitle || '—'}</div>
                                                </td>
                                                <td className="px-5 py-4 font-medium text-ink">{paper.title}</td>
                                                <td className="px-5 py-4">{paper.creator || '—'}</td>
                                                <td className="px-5 py-4">
                                                    {paper.templateName
                                                        ? <><div>{paper.templateName}</div><div className="text-xs text-muted-text">Version {paper.templateVersion}</div></>
                                                        : <><div>—</div><div className="text-xs text-muted-text">Version -</div></>}
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap">{formatDate(paper.examinationDate)}</td>
                                                <td className="px-5 py-4">
                                                    <span className="inline-flex rounded-full border border-emerald-300/40 bg-gradient-to-r from-emerald-500 to-teal-600 px-2.5 py-1 text-xs font-semibold text-white shadow-[0_0_12px_rgba(16,185,129,0.22)]">
                                                        {formatStatus(paper.status)}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap">{paper.lastGeneratedAt ? formatDate(paper.lastGeneratedAt) : 'Not generated'}</td>
                                                <td className="px-5 py-4 whitespace-nowrap">
                                                    <div className="flex items-center gap-2">
                                                        {paper.pdfPreviewUrl && (
                                                            <a
                                                                href={pdfProxyUrl(paper.pdfPreviewUrl)}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                aria-label={`Open PDF for ${paper.title}`}
                                                                title="Open PDF"
                                                                className="inline-flex size-9 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary-tint hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                                            >
                                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                                                                    <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
                                                                    <circle cx="12" cy="12" r="2.5" />
                                                                </svg>
                                                            </a>
                                                        )}
                                                        {paper.pdfDownloadUrl && (
                                                            <a
                                                                href={pdfProxyUrl(paper.pdfDownloadUrl)}
                                                                aria-label={`Download PDF for ${paper.title}`}
                                                                title="Download PDF"
                                                                className="inline-flex size-9 items-center justify-center rounded-lg text-muted-text transition-colors hover:bg-background hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                                            >
                                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                                                                    <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3" />
                                                                </svg>
                                                            </a>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            {papers.total > 0 && (
                                <nav className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 text-sm sm:px-6" aria-label="Generated paper pages">
                                    <p className="text-muted-text">Showing {papers.from}–{papers.to} of {papers.total}</p>
                                    <div className="flex items-center gap-3">
                                        <button
                                            type="button"
                                            disabled={!papers.prev_page_url}
                                            onClick={() => papers.prev_page_url && router.get(papers.prev_page_url, {}, { preserveState: true, preserveScroll: true })}
                                            className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-background disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            Previous
                                        </button>
                                        <span className="min-w-20 text-center text-xs font-medium text-muted-text" aria-live="polite">
                                            Page {papers.current_page} of {papers.last_page}
                                        </span>
                                        <button
                                            type="button"
                                            disabled={!papers.next_page_url}
                                            onClick={() => papers.next_page_url && router.get(papers.next_page_url, {}, { preserveState: true, preserveScroll: true })}
                                            className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-background disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            Next
                                        </button>
                                    </div>
                                </nav>
                            )}
                        </>
                    )}
                </section>
            </div>
        </main>
    );
}
