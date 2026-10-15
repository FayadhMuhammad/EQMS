import { Link, usePage } from '@inertiajs/react';

import { AdminNavigation } from '@/components/admin/Navigation';
import { Button } from '@/components/ui/button';

interface TemplateSummary {
    id: number;
    code: string;
    name: string;
    description: string | null;
    versionCount: number;
    activeVersion: number | null;
    isDefault: boolean;
}

interface PageProps {
    [key: string]: unknown;
    templates: TemplateSummary[];
}

export default function Index() {
    const { templates } = usePage<PageProps>().props;

    return (
        <main className="min-h-screen bg-slate-100 text-slate-900">
            <AdminNavigation />
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <section className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-800">Academic setup</p>
                        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Examination templates</h1>
                        <p className="mt-2 text-sm text-slate-600">Review template definitions and their saved versions.</p>
                    </div>
                    <Button asChild>
                        <Link href="/admin/templates/create">Create template</Link>
                    </Button>
                </section>

                <section className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    {templates.length > 0 ? (
                        <ul className="divide-y divide-slate-100">
                            {templates.map((template) => (
                                <li key={template.id} className="flex flex-wrap items-center justify-between gap-4 p-5 sm:px-6">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="font-semibold text-slate-950">{template.name}</h2>
                                            {template.isDefault && (
                                                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-900">
                                                    Default
                                                </span>
                                            )}
                                        </div>
                                        <p className="mt-1 text-sm text-slate-600">
                                            {template.code} · {template.versionCount} {template.versionCount === 1 ? 'version' : 'versions'}
                                            {template.activeVersion !== null ? ` · Active version ${template.activeVersion}` : ''}
                                        </p>
                                        {template.description && <p className="mt-2 text-sm text-slate-500">{template.description}</p>}
                                    </div>
                                    <Button asChild variant="outline">
                                        <Link href={`/admin/templates/${template.id}/edit`}>Edit versions</Link>
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="px-6 py-12 text-center">
                            <h2 className="font-semibold text-slate-950">No templates yet</h2>
                            <p className="mt-2 text-sm text-slate-600">Create a template definition to start tracking its versions.</p>
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
