import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState, type FormEvent } from 'react';

import { AdminNavigation } from '@/components/admin/Navigation';
import { useConfirmation } from '@/components/ConfirmationDialog';
import { PdfReviewViewer } from '@next/components/PdfReviewViewer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface TemplateVersion {
    id: number;
    number: number;
    createdAt: string | null;
    isCurrent: boolean;
    isDraft: boolean;
    isDeletable: boolean;
}

interface TemplateSummary {
    id: number;
    code: string;
    name: string;
    description: string | null;
    isCurrent: boolean;
    versions: TemplateVersion[];
}

interface PageProps {
    [key: string]: unknown;
    templates: TemplateSummary[];
    templatePagination: {
        currentPage: number;
        lastPage: number;
        from: number | null;
        to: number | null;
        total: number;
        previousUrl: string | null;
        nextUrl: string | null;
    };
    hasActiveDefault: boolean;
    flash: { success?: string | null; error?: string | null };
}

export default function Index() {
    const { templates, templatePagination, hasActiveDefault, flash } = usePage<PageProps>().props;
    const { confirm, dialog } = useConfirmation();
    const [createOpen, setCreateOpen] = useState(false);
    const [createName, setCreateName] = useState('');
    const [startFrom, setStartFrom] = useState<'blank' | 'starter' | 'default'>(hasActiveDefault ? 'default' : 'starter');
    const [preparing, setPreparing] = useState(false);
    const [createError, setCreateError] = useState('');
    const [preview, setPreview] = useState<{ templateName: string; versionNumber: number; url: string } | null>(null);

    useEffect(() => {
        if (!preview) return;
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setPreview(null);
        };
        window.addEventListener('keydown', closeOnEscape);
        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [preview]);

    const startCreate = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (preparing || !createName.trim()) return;
        if (startFrom === 'default' && !hasActiveDefault) {
            setCreateError('There is no active default template to copy. Choose the starter or a blank canvas.');
            return;
        }
        setCreateError('');
        router.get('/admin/templates/create', { name: createName.trim(), start_from: startFrom }, {
            preserveState: false,
            onStart: () => setPreparing(true),
            onError: (errors) => {
                setCreateError(Object.values(errors).flat().join(' ') || 'The template editor could not be opened.');
                setPreparing(false);
            },
            onFinish: () => setPreparing(false),
        });
    };

    const activateVersion = async (template: TemplateSummary, version: TemplateVersion) => {
        if (version.isCurrent) return;
        const confirmed = await confirm({
            title: `Activate version ${version.number}?`,
            message: `Set version ${version.number} of "${template.name}" as active? This will replace ${templates.find((item) => item.isCurrent)?.name ?? 'the active template'} for new lecturer papers. Existing papers will keep their saved template version.`,
            confirmLabel: 'Activate version',
        });
        if (!confirmed) return;

        router.put(`/admin/templates/${template.id}/versions/${version.id}/activate`, {}, {
            preserveScroll: true,
        });
    };

    const deleteVersion = async (template: TemplateSummary, version: TemplateVersion) => {
        const confirmed = await confirm({
            title: `Delete version ${version.number}?`,
            message: `Delete version ${version.number} of "${template.name}"? This cannot be undone.`,
            confirmLabel: 'Delete version',
            destructive: true,
        });
        if (!confirmed) return;

        router.delete(`/admin/templates/${template.id}/versions/${version.id}`, { preserveScroll: true });
    };

    return (
        <main className="workspace-page min-h-screen bg-background text-ink">
            <AdminNavigation />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <section className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Academic setup</p>
                        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-navy">Examination templates</h1>
                        <p className="mt-2 text-sm text-muted-text">
                            Manage templates and choose which version is used for new examination papers.
                        </p>
                    </div>
                    <Button type="button" onClick={() => {
                        setCreateError('');
                        setCreateOpen(true);
                    }}>
                        + New Template
                    </Button>
                </section>

                {flash?.success && (
                    <div className="mt-5 rounded-xl border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">
                        {flash.success}
                    </div>
                )}
                {flash?.error && (
                    <div className="mt-5 rounded-xl border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">
                        {flash.error}
                    </div>
                )}

                <section className="mt-6 overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--surface-shadow)]">
                    {templates.length > 0 ? (
                        <>
                            {templates.map((template, templateIndex) => {
                                return (
                                    <article key={template.id} className={templateIndex < templates.length - 1 ? 'overflow-hidden border-b border-border' : 'overflow-hidden'}>
                                        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-white p-5 sm:px-6">
                                            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                                                <h2 className="font-semibold text-ink">{template.name}</h2>
                                                <span className="rounded bg-background px-2 py-1 font-mono text-xs font-medium text-muted-text">{template.code}</span>
                                                {template.description && <p className="basis-full text-sm text-muted-text">{template.description}</p>}
                                            </div>
                                        </header>

                                        <section aria-label={`Versions of ${template.name}`}>
                                            <div className="flex items-center justify-between border-b border-border bg-background/60 px-5 py-2.5 sm:px-6">
                                                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-text">Versions</h3>
                                            </div>
                                            <div className="divide-y divide-border">
                                                {template.versions.map((version) => (
                                                    <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
                                                        <div className="flex min-w-0 items-start gap-3">
                                                            <span
                                                                aria-hidden="true"
                                                                className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary-tint text-primary"
                                                                style={{ boxShadow: '0 0 14px rgb(var(--primary-rgb) / 0.18)' }}
                                                            >
                                                                <TemplateIcon />
                                                            </span>
                                                            <span className="min-w-0">
                                                                <span className="flex flex-wrap items-center gap-2 font-medium text-ink">
                                                                    Version {version.number}
                                                                    {version.isCurrent && (
                                                                        <span className="rounded-full bg-success-bg px-2 py-0.5 text-xs font-medium text-success">
                                                                            Active
                                                                        </span>
                                                                    )}
                                                                    {version.isDraft && (
                                                                        <span className="rounded-full bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning">
                                                                            Draft
                                                                        </span>
                                                                    )}
                                                                </span>
                                                                <span className="mt-1 block text-xs text-muted-text">
                                                                    {version.createdAt ?? 'Date unavailable'}
                                                                </span>
                                                            </span>
                                                        </div>
                                                        <div className="flex shrink-0 items-center gap-2">
                                                            <input
                                                                type="checkbox"
                                                                checked={version.isCurrent}
                                                                disabled={version.isCurrent}
                                                                className="size-4 shrink-0 accent-primary disabled:cursor-not-allowed"
                                                                aria-label={version.isCurrent
                                                                    ? `Active version ${version.number} of ${template.name}`
                                                                    : `Set version ${version.number} of ${template.name} as active`}
                                                                title={version.isCurrent ? 'Currently active' : 'Set as active for new papers'}
                                                                onChange={() => activateVersion(template, version)}
                                                            />
                                                            <Button asChild variant="ghost" size="icon" aria-label={`Edit version ${version.number} of ${template.name}`} title="Edit version">
                                                                <Link href={`/admin/templates/${template.id}/versions/${version.id}/edit`}>
                                                                    <PencilIcon />
                                                                </Link>
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="icon"
                                                                aria-label={`Preview version ${version.number} of ${template.name}`}
                                                                title="Preview PDF"
                                                                onClick={() => setPreview({
                                                                    templateName: template.name,
                                                                    versionNumber: version.number,
                                                                    url: `/api/laravel/admin/templates/${template.id}/versions/${version.id}/preview`,
                                                                })}
                                                            >
                                                                <EyeIcon />
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="icon"
                                                                disabled={version.isCurrent || !version.isDeletable}
                                                                className={version.isCurrent || !version.isDeletable
                                                                    ? 'text-muted-text'
                                                                    : 'text-danger hover:bg-danger-bg hover:text-danger'}
                                                                aria-label={version.isCurrent
                                                                    ? `Cannot delete active version ${version.number} of ${template.name}`
                                                                    : version.isDeletable
                                                                        ? `Delete unused version ${version.number} of ${template.name}`
                                                                        : `Cannot delete version ${version.number} of ${template.name}: used by an existing paper or PDF record`}
                                                                title={version.isCurrent
                                                                    ? 'The active version cannot be deleted.'
                                                                    : version.isDeletable
                                                                        ? 'Delete unused version'
                                                                        : 'This version is used by an existing paper or PDF record.'}
                                                                onClick={() => deleteVersion(template, version)}
                                                            >
                                                                <TrashIcon />
                                                            </Button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </section>
                                    </article>
                                );
                            })}
                            {templatePagination.total > 0 && (
                                <nav
                                    aria-label="Template pages"
                                    className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/50 px-5 py-4 sm:px-6"
                                >
                                    <p className="text-sm text-muted-text">
                                        Showing {templatePagination.from}–{templatePagination.to} of {templatePagination.total}
                                    </p>
                                    <div className="flex items-center gap-3">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={!templatePagination.previousUrl}
                                            onClick={() => templatePagination.previousUrl && router.get(templatePagination.previousUrl, {}, { preserveScroll: true })}
                                        >
                                            Previous
                                        </Button>
                                        <span className="min-w-20 text-center text-xs font-medium text-muted-text" aria-live="polite">
                                            Page {templatePagination.currentPage} of {templatePagination.lastPage}
                                        </span>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={!templatePagination.nextUrl}
                                            onClick={() => templatePagination.nextUrl && router.get(templatePagination.nextUrl, {}, { preserveScroll: true })}
                                        >
                                            Next
                                        </Button>
                                    </div>
                                </nav>
                            )}
                        </>
                    ) : (
                        <div className="px-6 py-12 text-center">
                            <h2 className="font-semibold text-ink">No templates yet</h2>
                            <p className="mt-2 text-sm text-muted-text">Create a template definition to start tracking its versions.</p>
                        </div>
                    )}
                </section>
            </div>
            {createOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 p-4" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget && !preparing) setCreateOpen(false);
                }}>
                    <form role="dialog" aria-modal="true" aria-labelledby="create-template-title" onSubmit={startCreate} className="w-full max-w-lg space-y-4 rounded-2xl bg-surface p-6 shadow-[var(--surface-shadow)]">
                        <div>
                            <h2 id="create-template-title" className="text-xl font-semibold text-ink">New template</h2>
                            <p className="mt-1 text-sm text-muted-text">Choose a name and a starting layout for the A4 canvas.</p>
                        </div>
                        <div>
                            <Label htmlFor="new-template-name">Template name</Label>
                            <Input id="new-template-name" value={createName} maxLength={255} required autoFocus onChange={(event) => setCreateName(event.target.value)} className="mt-1.5" />
                        </div>
                        <div>
                            <Label htmlFor="new-template-start">Start from</Label>
                            <select id="new-template-start" value={startFrom} onChange={(event) => setStartFrom(event.target.value as typeof startFrom)} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm">
                                <option value="starter">UUM starter</option>
                                <option value="blank">Blank canvas</option>
                                <option value="default" disabled={!hasActiveDefault}>Active default template</option>
                            </select>
                            {!hasActiveDefault && <p className="mt-1 text-xs text-muted-text">No active default template is available.</p>}
                        </div>
                        {createError && <p role="alert" className="rounded-lg border border-danger bg-danger-bg px-3 py-2 text-sm text-danger">{createError}</p>}
                        <div className="flex justify-end gap-2 border-t border-border pt-4">
                            <Button type="button" variant="outline" disabled={preparing} onClick={() => setCreateOpen(false)}>Cancel</Button>
                            <Button type="submit" disabled={preparing || !createName.trim()}>{preparing ? 'Preparing canvas…' : 'Continue to editor'}</Button>
                        </div>
                    </form>
                </div>
            )}
            {preview && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-3 sm:p-6"
                    role="presentation"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setPreview(null);
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="template-pdf-preview-title"
                        className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-2xl"
                    >
                        <header className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 sm:px-6">
                            <h2 id="template-pdf-preview-title" className="min-w-0 truncate font-semibold text-ink">
                                PDF preview · {preview.templateName} · Version {preview.versionNumber}
                            </h2>
                            <Button type="button" variant="outline" size="sm" autoFocus onClick={() => setPreview(null)}>
                                Close
                            </Button>
                        </header>
                        <div className="min-h-0 flex-1 overflow-hidden p-3 sm:p-5">
                            <PdfReviewViewer
                                url={preview.url}
                                annotations={[]}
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

function TemplateIcon() {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-5"
        >
            <path d="M7 3.75h7l4 4v12.5H7z" />
            <path d="M14 3.75v4h4M10 12h5M10 16h5" />
        </svg>
    );
}

function PencilIcon() {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4"
        >
            <path d="m16 4 4 4" />
            <path d="M5 19l4-.8L20 7.2 16.8 4 5.8 15.2 5 19z" />
        </svg>
    );
}

function EyeIcon() {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4"
        >
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    );
}

function TrashIcon() {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4"
        >
            <path d="M3 6h18" />
            <path d="M8 6V4h8v2" />
            <path d="m19 6-1 14H6L5 6" />
            <path d="M10 11v5M14 11v5" />
        </svg>
    );
}
