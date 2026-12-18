import { router, useForm, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';

import CanvasEditor, { type CanvasDocument } from '@/Pages/Admin/Templates/CanvasEditor';
import { PdfReviewViewer } from '@next/components/PdfReviewViewer';
import { Button } from '@/components/ui/button';
import { AdminNavigation } from '@/components/admin/Navigation';
import { useConfirmation } from '@/components/ConfirmationDialog';

interface Template {
    id: number;
    versionId: number | null;
    code: string;
    name: string;
    description: string | null;
    version: number | null;
    isActiveVersion: boolean;
    isDraft: boolean;
    layoutSettings: CanvasDocument;
}

interface PageProps {
    [key: string]: unknown;
    template: Template | null;
    defaultSettings: CanvasDocument;
    starterSettings: CanvasDocument;
    activeDefaultSettings: CanvasDocument | null;
    initialName?: string;
    initialCode?: string;
    initialStartFrom?: 'blank' | 'starter' | 'default';
    flash: { success?: string | null };
}

export default function Edit() {
    const { confirm, dialog } = useConfirmation();
    const {
        template,
        defaultSettings,
        starterSettings,
        activeDefaultSettings,
        initialName = '',
        initialCode = '',
        initialStartFrom = 'starter',
        flash,
    } = usePage<PageProps>().props;
    const startingSettings = useMemo(() => {
        if (template) return template.layoutSettings;
        if (initialStartFrom === 'default' && activeDefaultSettings) return activeDefaultSettings;
        if (initialStartFrom === 'blank') {
            return { ...defaultSettings, cover: { elements: [] }, inner: { elements: [] } };
        }
        return defaultSettings;
    }, [activeDefaultSettings, defaultSettings, initialStartFrom, template]);
    const { data, setData, post, processing, errors, transform } = useForm({
        code: template?.code ?? initialCode,
        name: template?.name ?? initialName,
        description: template?.description ?? '',
        layout_settings_json: startingSettings,
    });
    const [csrfToken, setCsrfToken] = useState('');
    const [previewError, setPreviewError] = useState('');
    const [previewing, setPreviewing] = useState(false);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);

    const initialSnapshot = useMemo(() => JSON.stringify({
        code: template?.code ?? initialCode,
        name: template?.name ?? initialName,
        description: template?.description ?? '',
        settings: startingSettings,
    }), [initialCode, initialName, startingSettings, template]);
    const currentSnapshot = JSON.stringify({
        code: data.code,
        name: data.name,
        description: data.description,
        settings: data.layout_settings_json,
    });
    const hasUnsavedChanges = currentSnapshot !== initialSnapshot;

    useEffect(() => {
        if (!previewUrl) return;
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setPreviewUrl(null);
        };
        window.addEventListener('keydown', closeOnEscape);
        return () => {
            window.removeEventListener('keydown', closeOnEscape);
            URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    useEffect(() => {
        let active = true;
        fetch('/api/laravel/csrf-token', {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
            credentials: 'same-origin',
        }).then(async (response) => {
            if (!response.ok) throw new Error('Could not initialize a secure template editing session.');
            const result = await response.json() as { token?: string };
            if (!result.token) throw new Error('Laravel did not provide a CSRF token.');
            if (active) setCsrfToken(result.token);
        }).catch((error: unknown) => {
            if (active) setPreviewError(error instanceof Error ? error.message : 'Could not initialize secure template actions.');
        });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (!hasUnsavedChanges) return;
        const warnOnExit = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', warnOnExit);
        return () => window.removeEventListener('beforeunload', warnOnExit);
    }, [hasUnsavedChanges]);

    useEffect(() => {
        if (!hasUnsavedChanges) return;
        let confirmationPending = false;
        const confirmInternalNavigation = async (event: MouseEvent) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const target = event.target;
            if (!(target instanceof Element)) return;
            const link = target.closest('a[href]');
            if (!(link instanceof HTMLAnchorElement)) return;
            const destination = new URL(link.href, window.location.href);
            if (
                destination.origin !== window.location.origin
                || destination.pathname === window.location.pathname
                || link.target === '_blank'
                || link.hasAttribute('download')
            ) return;
            event.preventDefault();
            if (confirmationPending) return;
            event.stopImmediatePropagation();
            confirmationPending = true;
            const confirmed = await confirm({
                title: 'Leave without saving?',
                message: 'You have unsaved changes. Leave without saving?',
                confirmLabel: 'Leave page',
                destructive: true,
            });
            confirmationPending = false;
            if (confirmed) router.get(`${destination.pathname}${destination.search}${destination.hash}`);
        };
        document.addEventListener('click', confirmInternalNavigation, true);
        return () => document.removeEventListener('click', confirmInternalNavigation, true);
    }, [confirm, hasUnsavedChanges]);

    const updateDocument = useCallback((document: CanvasDocument) => {
        setData('layout_settings_json', document);
    }, [setData]);

    const save = async (event?: FormEvent<HTMLFormElement>, activate = false) => {
        event?.preventDefault();
        if (template) {
            if (activate) {
                const confirmed = await confirm({
                    title: 'Save and activate this template?',
                    message: 'Save this draft and make it active for new papers? Existing papers will keep their saved template version.',
                    confirmLabel: 'Save and activate',
                });
                if (!confirmed) return;
            }
            transform((formData) => ({ ...formData, _method: 'PUT', activate }));
            const updateUrl = template.versionId
                ? `/admin/templates/${template.id}/versions/${template.versionId}`
                : `/admin/templates/${template.id}`;
            post(updateUrl, {
                onFinish: () => transform((formData) => formData),
            });
        } else {
            post('/admin/templates');
        }
    };

    const preview = async () => {
        const formData = new FormData();
        formData.append('_token', csrfToken);
        formData.append('layout_settings_json', JSON.stringify(data.layout_settings_json));
        setPreviewError('');
        setPreviewing(true);
        try {
            const response = await fetch('/api/laravel/admin/templates/preview', {
                method: 'POST',
                body: formData,
                credentials: 'same-origin',
                headers: { Accept: 'application/pdf' },
            });
            if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) {
                const message = (await response.text()).trim();
                throw new Error(message || `Template preview failed (HTTP ${response.status}).`);
            }
            setPreviewUrl(URL.createObjectURL(await response.blob()));
        } catch (error) {
            setPreviewError(error instanceof Error ? error.message : 'Could not generate the template preview.');
        } finally {
            setPreviewing(false);
        }
    };

    const uploadImage = async (file: File): Promise<string> => {
        if (!csrfToken) throw new Error('Wait for the secure image upload session to finish initializing.');
        const body = new FormData();
        body.append('_token', csrfToken);
        body.append('image', file, file.name);
        const response = await fetch('/api/laravel/admin/templates/assets', {
            method: 'POST',
            body,
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
        });
        if (!response.ok) {
            const result = await response.json().catch(() => null) as { message?: string; errors?: Record<string, string[]> } | null;
            const validationError = result?.errors ? Object.values(result.errors).flat()[0] : null;
            throw new Error(validationError ?? result?.message ?? `Image upload failed (HTTP ${response.status}).`);
        }
        const result = await response.json() as { assetId?: string };
        if (!result.assetId) throw new Error('The image upload response did not include an asset ID.');
        return result.assetId;
    };

    const leaveEditor = async () => {
        if (hasUnsavedChanges) {
            const confirmed = await confirm({
                title: 'Leave without saving?',
                message: 'You have unsaved changes. Leave without saving?',
                confirmLabel: 'Leave page',
                destructive: true,
            });
            if (!confirmed) return;
        }
        router.get('/admin/templates');
    };

    const errorMessages = Object.values(errors).filter(Boolean);

    return (
        <main className="workspace-page template-editor-page min-h-screen bg-background text-ink">
            <AdminNavigation />
            <div className="px-4 pb-8 sm:px-6 lg:px-8">
                <form id="template-editor" onSubmit={save} className="mx-auto max-w-[1900px]">
                    {flash?.success && (
                        <div className="mb-4 rounded-xl border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">
                            {flash.success}
                        </div>
                    )}
                    {previewError && (
                        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">
                            <span>{previewError}</span>
                            <button type="button" onClick={() => setPreviewError('')} aria-label="Dismiss error" className="font-bold">×</button>
                        </div>
                    )}
                    {errorMessages.length > 0 && (
                        <div className="mb-4 rounded-xl border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">
                            <p className="font-semibold">Please correct the template before saving.</p>
                            <ul className="mt-1 list-inside list-disc">
                                {errorMessages.map((message, index) => <li key={index}>{message}</li>)}
                            </ul>
                        </div>
                    )}

                    <CanvasEditor
                        initialDocument={startingSettings}
                        starterSettings={starterSettings}
                        csrfToken={csrfToken}
                        onDocumentChange={updateDocument}
                        onImageUpload={uploadImage}
                        onPreview={() => void preview()}
                        onSave={() => save()}
                        saving={processing}
                        previewing={previewing}
                        templateName={data.name}
                        templateCode={data.code}
                        templateDescription={data.description}
                        editableTemplateCode={!template}
                        onTemplateNameChange={(value) => setData('name', value)}
                        onTemplateCodeChange={(value) => setData('code', value)}
                        onTemplateDescriptionChange={(value) => setData('description', value)}
                        hasUnsavedChanges={hasUnsavedChanges}
                        versionStatus={template
                            ? template.isDraft
                                ? `Draft version ${template.version ?? ''}`
                                : template.isActiveVersion
                                    ? `Active version ${template.version ?? ''}`
                                    : `Saved version ${template.version ?? ''}`
                            : null}
                        saveLabel={template ? 'Save draft' : 'Save template'}
                        onSaveAndActivate={template ? () => save(undefined, true) : undefined}
                        onBack={leaveEditor}
                    />
                    <button type="submit" className="sr-only" aria-hidden="true" tabIndex={-1}>Save template</button>
                </form>
            </div>
            {previewUrl && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-3 sm:p-6"
                    role="presentation"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setPreviewUrl(null);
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
                                PDF preview · {data.name || 'Template'}
                            </h2>
                            <Button type="button" variant="outline" size="sm" autoFocus onClick={() => setPreviewUrl(null)}>
                                Close
                            </Button>
                        </header>
                        <div className="min-h-0 flex-1 overflow-hidden p-3 sm:p-5">
                            <PdfReviewViewer
                                url={previewUrl}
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
