import { Link, useForm, usePage } from '@inertiajs/react';
import { Fragment, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';

import { AdminNavigation } from '@/components/admin/Navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type HeaderField = 'course_code' | 'course_name' | 'exam_date' | 'exam_time' | 'venue' | 'session_year' | 'exam_type' | 'page_number';
type Zone = 'left' | 'center' | 'right';
type TextSize = 'small' | 'normal' | 'large';
type HeaderItem = {
    field: HeaderField;
    style: { bold: boolean; italic: boolean; underline: boolean; size: TextSize };
};
type CoverToggle = 'topBanner' | 'logo' | 'titleLines' | 'infoTable' | 'instructions' | 'candidateBlock' | 'notice' | 'bottomBanner';

interface LayoutSettings {
    page: {
        margins: { top: number; bottom: number; left: number; right: number };
        font: 'helvetica' | 'computer-modern' | 'times' | 'palatino';
        fontSize: 10 | 11 | 12;
        lineSpacing: 1 | 1.1 | 1.2 | 1.5;
        answerSpacePerMark: number;
        logoHeightCm: number;
    };
    questions: {
        spaceBeforeQuestionMm: number;
        spaceBeforePartMm: number;
        minAnswerSpaceCm: number;
        answerArea: 'blank' | 'lines';
        lineGapMm: number;
        marksPosition: 'below_right' | 'inline_right';
        numberStyle: 'dot' | 'paren';
        partStyle: 'paren' | 'wrapped';
        keepTogether: boolean;
    };
    header: Record<Zone, HeaderItem[]>;
    footer: Record<Zone, HeaderItem[]>;
    cover: {
        [key in CoverToggle]: boolean;
    } & {
        topBannerText: string;
        titleLinesText: string[];
        infoTableRows: { label: string; value: string }[];
        noticeText: string;
        bottomBannerText: string;
        candidateBlockFields: {
            matricNo: boolean;
            icNo: boolean;
            lecturerName: boolean;
            group: boolean;
            tableNo: boolean;
        };
    };
    instructions: string[];
}

interface TemplateVersion {
    number: number;
    isApproved: boolean;
    createdAt: string | null;
    creator: string | null;
}

interface Template {
    id: number;
    code: string;
    name: string;
    description: string | null;
    version: number | null;
    isApproved: boolean;
    isDefault: boolean;
    hasLogo: boolean;
    layoutSettings: LayoutSettings;
    versions: TemplateVersion[];
}

interface PageProps {
    [key: string]: unknown;
    template: Template | null;
    defaultSettings: LayoutSettings;
    flash: { success?: string | null };
}

const fieldLabels: Record<HeaderField, string> = {
    course_code: 'Course code',
    course_name: 'Course name',
    exam_date: 'Exam date',
    exam_time: 'Exam time',
    venue: 'Venue',
    session_year: 'Session and year',
    exam_type: 'Exam type',
    page_number: 'Page number',
};

const coverLabels: Record<CoverToggle, string> = {
    topBanner: 'Top banner',
    logo: 'Logo',
    titleLines: 'Title lines',
    infoTable: 'Info table (course, date, time, venue)',
    instructions: 'Instructions',
    candidateBlock: 'Candidate block (matric, ID, lecturer, group, table)',
    notice: 'Notice',
    bottomBanner: 'Bottom banner',
};

const itemOptions: HeaderField[] = [
    'course_code',
    'course_name',
    'exam_date',
    'exam_time',
    'venue',
    'session_year',
    'exam_type',
    'page_number',
];

function previewFieldValue(field: HeaderField): string {
    return {
        course_code: 'CSCI 204',
        course_name: 'PROGRAMMING FOUNDATIONS',
        exam_date: '14 OCTOBER 2026',
        exam_time: '9.00 A.M. – 11.00 A.M. (2 HOURS)',
        venue: 'ROOM 101',
        session_year: '2026/2027',
        exam_type: 'PRACTICE ASSESSMENT',
        page_number: '1',
    }[field];
}

const previewValues: Record<string, string> = {
    course_code: 'CSCI 204',
    course_name: 'Programming Foundations',
    course_name_upper: 'PROGRAMMING FOUNDATIONS',
    exam_type: 'PRACTICE ASSESSMENT',
    semester_name: 'AUTUMN TERM',
    session: '2026/2027',
    exam_date: '14 OCTOBER 2026',
    exam_time: '9.00 A.M. – 11.00 A.M. (2 HOURS)',
    venue: 'ROOM 101',
    question_count: '6',
    question_count_words: 'SIX',
    page_count: '6',
    page_count_words: 'SIX',
    title: 'Programming Foundations: Practice Assessment',
};

function previewText(text: string): string {
    return text.replace(/\{([a-z_]+)\}/g, (token, key: string) => previewValues[key] ?? token);
}

function previewRichText(text: string) {
    return previewText(text).split(/(\*\*.*?\*\*)/g).map((part, index) => (
        part.startsWith('**') && part.endsWith('**')
            ? <strong key={index}>{part.slice(2, -2)}</strong>
            : part
    ));
}

function newHeaderItem(field: HeaderField): HeaderItem {
    return {
        field,
        style: { bold: false, italic: false, underline: false, size: 'normal' },
    };
}

export default function Edit() {
    const { template, defaultSettings, flash } = usePage<PageProps>().props;
    const startingSettings = template?.layoutSettings ?? defaultSettings;
    const { data, setData, post, processing, errors, transform } = useForm({
        code: template?.code ?? '',
        name: template?.name ?? '',
        description: template?.description ?? '',
        layout_settings_json: startingSettings,
        is_approved: template?.isApproved ?? false,
        logo: null as File | null,
    });
    const [previewError, setPreviewError] = useState('');
    const [previewing, setPreviewing] = useState(false);
    const [csrfToken, setCsrfToken] = useState('');
    const [selectedItem, setSelectedItem] = useState<{ section: 'header' | 'footer'; zone: Zone; index: number } | null>(null);
    const [logoPreviewUrl, setLogoPreviewUrl] = useState('');

    const initialSnapshot = useMemo(
        () => JSON.stringify({
            code: template?.code ?? '',
            name: template?.name ?? '',
            description: template?.description ?? '',
            settings: startingSettings,
            isApproved: template?.isApproved ?? false,
        }),
        [startingSettings, template],
    );
    const currentSnapshot = JSON.stringify({
        code: data.code,
        name: data.name,
        description: data.description,
        settings: data.layout_settings_json,
        isApproved: data.is_approved,
    });
    const hasUnsavedChanges = currentSnapshot !== initialSnapshot || data.logo !== null;
    const settings = data.layout_settings_json;
    const canPreview = Boolean(template) && Boolean(csrfToken) && !processing && !previewing;

    useEffect(() => {
        let active = true;
        fetch('/api/laravel/csrf-token', {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
            credentials: 'same-origin',
        }).then(async (response) => {
            if (!response.ok) throw new Error('Could not initialize a secure Laravel session.');
            const csrfData = await response.json() as { token?: string };
            if (!csrfData.token) throw new Error('Laravel did not provide a CSRF token.');
            if (active) setCsrfToken(csrfData.token);
        }).catch((error: unknown) => {
            if (active) setPreviewError(error instanceof Error ? error.message : 'Could not initialize the PDF preview session.');
        });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (!data.logo) {
            setLogoPreviewUrl('');
            return;
        }
        const objectUrl = URL.createObjectURL(data.logo);
        setLogoPreviewUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [data.logo]);

    const setPage = <K extends keyof LayoutSettings['page']>(key: K, value: LayoutSettings['page'][K]) => {
        setData('layout_settings_json', {
            ...settings,
            page: { ...settings.page, [key]: value },
        });
    };

    const setMargin = (key: keyof LayoutSettings['page']['margins'], value: number) => {
        setData('layout_settings_json', {
            ...settings,
            page: { ...settings.page, margins: { ...settings.page.margins, [key]: value } },
        });
    };

    const updateZone = (
        section: 'header' | 'footer',
        zone: Zone,
        update: (items: HeaderItem[]) => HeaderItem[],
    ) => {
        setData('layout_settings_json', {
            ...settings,
            [section]: { ...settings[section], [zone]: update(settings[section][zone]) },
        });
    };

    const toggleStyle = (property: 'bold' | 'italic' | 'underline') => {
        if (!selectedItem) return;
        updateZone(selectedItem.section, selectedItem.zone, (items) =>
            items.map((item, index) => index === selectedItem.index
                ? { ...item, style: { ...item.style, [property]: !item.style[property] } }
                : item),
        );
    };

    const setSelectedSize = (size: TextSize) => {
        if (!selectedItem) return;
        updateZone(selectedItem.section, selectedItem.zone, (items) =>
            items.map((item, index) => index === selectedItem.index
                ? { ...item, style: { ...item.style, size } }
                : item),
        );
    };

    const setCover = (key: CoverToggle, enabled: boolean) => {
        setData('layout_settings_json', {
            ...settings,
            cover: { ...settings.cover, [key]: enabled },
        });
    };

    const setQuestion = <K extends keyof LayoutSettings['questions']>(
        key: K,
        value: LayoutSettings['questions'][K],
    ) => {
        setData('layout_settings_json', {
            ...settings,
            questions: { ...settings.questions, [key]: value },
        });
    };

    const setCoverText = (
        key: 'topBannerText' | 'noticeText' | 'bottomBannerText',
        value: string,
    ) => {
        setData('layout_settings_json', {
            ...settings,
            cover: { ...settings.cover, [key]: value },
        });
    };

    const setInstruction = (index: number, value: string) => {
        setData('layout_settings_json', {
            ...settings,
            instructions: settings.instructions.map((instruction, itemIndex) => itemIndex === index ? value : instruction),
        });
    };

    const previewZone = (items: HeaderItem[]) => items.map((item, index) => (
        <span
            key={`${item.field}-${index}`}
            className={[
                item.style.bold ? 'font-bold' : '',
                item.style.italic ? 'italic' : '',
                item.style.underline ? 'underline' : '',
                item.style.size === 'small' ? 'text-[6px]' : '',
                item.style.size === 'large' ? 'text-[9px]' : '',
            ].filter(Boolean).join(' ')}
        >
            {previewFieldValue(item.field)}
        </span>
    ));

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (template) {
            transform((formData) => ({ ...formData, _method: 'PUT' }));
            post(`/admin/templates/${template.id}`, {
                onFinish: () => transform((formData) => formData),
            });
        } else {
            post('/admin/templates');
        }
    };

    const uploadLogo = (event: ChangeEvent<HTMLInputElement>) => {
        setData('logo', event.target.files?.[0] ?? null);
        setPreviewError('');
    };

    const renderZones = (section: 'header' | 'footer') => (
        <>
            <p className="text-sm font-semibold text-ink">{section === 'header' ? 'Header' : 'Footer'}</p>
            <div className="grid gap-3 md:grid-cols-3">
                {(['left', 'center', 'right'] as const).map((zone) => (
                    <div key={`${section}-${zone}`} className="rounded-xl border border-dashed border-border bg-background/70 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-text">{zone}</p>
                        <div className="mt-2 min-h-12 space-y-2">
                            {settings[section][zone].length === 0 && (
                                <p className="py-2 text-xs text-muted-text">No items</p>
                            )}
                            {settings[section][zone].map((item, index) => (
                                <div
                                    key={`${item.field}-${index}`}
                                    className={`flex items-center justify-between gap-2 rounded-lg border bg-surface p-2 text-sm ${
                                        selectedItem?.section === section && selectedItem.zone === zone && selectedItem.index === index
                                            ? 'border-primary ring-2 ring-primary'
                                            : 'border-border'
                                    }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => setSelectedItem({ section, zone, index })}
                                        className="min-w-0 flex-1 truncate text-left font-medium text-ink"
                                    >
                                        {fieldLabels[item.field]}
                                    </button>
                                    <span className="flex shrink-0 gap-1">
                                        <button
                                            type="button"
                                            className="rounded px-1 text-muted-text hover:bg-background disabled:opacity-40"
                                            aria-label={`Move ${fieldLabels[item.field]} up`}
                                            disabled={index === 0}
                                            onClick={() => updateZone(section, zone, (items) => {
                                                const next = [...items];
                                                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                                                return next;
                                            })}
                                        >↑</button>
                                        <button
                                            type="button"
                                            className="rounded px-1 text-muted-text hover:bg-background disabled:opacity-40"
                                            aria-label={`Move ${fieldLabels[item.field]} down`}
                                            disabled={index === settings[section][zone].length - 1}
                                            onClick={() => updateZone(section, zone, (items) => {
                                                const next = [...items];
                                                [next[index], next[index + 1]] = [next[index + 1], next[index]];
                                                return next;
                                            })}
                                        >↓</button>
                                        <button
                                            type="button"
                                            className="rounded px-1 text-danger hover:bg-danger-bg"
                                            aria-label={`Remove ${fieldLabels[item.field]}`}
                                            onClick={() => {
                                                updateZone(section, zone, (items) => items.filter((_, itemIndex) => itemIndex !== index));
                                                setSelectedItem(null);
                                            }}
                                        >×</button>
                                    </span>
                                </div>
                            ))}
                        </div>
                        <select
                            aria-label={`Add item to ${section} ${zone}`}
                            value=""
                            disabled={settings[section][zone].length >= 4}
                            onChange={(event) => {
                                if (!event.target.value) return;
                                updateZone(section, zone, (items) => [...items, newHeaderItem(event.target.value as HeaderField)]);
                            }}
                            className="mt-2 h-9 w-full rounded-lg border border-input bg-surface px-2 text-sm"
                        >
                            <option value="">Add item</option>
                            {itemOptions.map((field) => <option key={field} value={field}>{fieldLabels[field]}</option>)}
                        </select>
                    </div>
                ))}
            </div>
        </>
    );

    const selectedStyle = selectedItem
        ? settings[selectedItem.section][selectedItem.zone][selectedItem.index]?.style
        : undefined;

    return (
        <main className="min-h-screen bg-background text-ink">
            <AdminNavigation />
            <div className="mx-auto max-w-[1500px] px-4 py-7 sm:px-6 lg:px-8">
                <header className="flex flex-wrap items-start justify-between gap-5">
                    <div>
                        <Link href="/admin/templates" className="text-sm font-medium text-primary hover:text-navy">
                            Templates
                        </Link>
                        <div className="mt-2 flex flex-wrap items-center gap-3">
                            <h1 className="text-3xl font-semibold tracking-tight text-ink">
                                {template ? template.name : 'Create examination template'}
                            </h1>
                            {template && (
                                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                    hasUnsavedChanges ? 'bg-warning-bg text-warning' : 'bg-primary-tint text-navy'
                                }`}>
                                    {hasUnsavedChanges ? `Version ${(template.version ?? 0) + 1}, unsaved changes` : `Version ${template.version ?? 0}`}
                                </span>
                            )}
                            {template?.isDefault && (
                                <span className="rounded-full bg-success-bg px-3 py-1 text-xs font-semibold text-success">Default template</span>
                            )}
                        </div>
                        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-text">
                            Changes are saved as an immutable version. PDF preview uses the current form settings and the last saved logo.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted-text">Uses saved logo</span>
                        <Button type="submit" form="template-preview-form" variant="outline" disabled={!canPreview}>
                            {previewing ? 'Generating…' : 'Preview PDF'}
                        </Button>
                        {!template && <span className="text-xs text-muted-text">Create the template first to enable preview.</span>}
                        {template && !csrfToken && <span className="text-xs text-warning">Preparing secure preview…</span>}
                        <Button type="submit" form="template-editor" disabled={processing}>
                            {processing ? 'Saving…' : template ? `Save as version ${(template.version ?? 0) + 1}` : 'Create template'}
                        </Button>
                    </div>
                </header>

                {flash?.success && (
                    <div className="mt-5 rounded-xl border border-border bg-success-bg px-4 py-3 text-sm text-success" role="status">
                        {flash.success}
                    </div>
                )}
                {previewError && (
                    <div className="mt-5 rounded-xl border border-danger bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">
                        {previewError}
                    </div>
                )}

                {template && (
                    <form
                        id="template-preview-form"
                        action="/api/laravel/admin/templates/preview"
                        method="post"
                        target="_blank"
                        className="sr-only"
                        onSubmit={() => {
                            setPreviewing(true);
                            window.setTimeout(() => setPreviewing(false), 1200);
                        }}
                    >
                        <input type="hidden" name="_token" value={csrfToken} />
                        <input type="hidden" name="template_id" value={template.id} />
                        <input type="hidden" name="layout_settings_json" value={JSON.stringify(settings)} />
                    </form>
                )}

                <form id="template-editor" onSubmit={submit} className="mt-6">
                    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
                        <div className="space-y-5">
                            <section className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)] sm:p-6">
                                <div>
                                    <h2 className="text-lg font-semibold text-ink">Page</h2>
                                    <p className="mt-1 text-sm text-muted-text">Set the page dimensions and typography used in the PDF preview.</p>
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    {!template && (
                                        <div>
                                            <Label htmlFor="template-code">Template code</Label>
                                            <Input
                                                id="template-code"
                                                value={data.code}
                                                onChange={(event) => setData('code', event.target.value)}
                                                maxLength={50}
                                                required
                                                className="mt-1.5"
                                            />
                                            {errors.code && <p className="mt-1 text-sm text-danger" role="alert">{errors.code}</p>}
                                        </div>
                                    )}
                                    <div className={!template ? '' : 'sm:col-span-2'}>
                                        <Label htmlFor="template-name">Template name</Label>
                                        <Input
                                            id="template-name"
                                            value={data.name}
                                            onChange={(event) => setData('name', event.target.value)}
                                            maxLength={255}
                                            required
                                            className="mt-1.5"
                                        />
                                        {errors.name && <p className="mt-1 text-sm text-danger" role="alert">{errors.name}</p>}
                                    </div>
                                </div>
                                <div>
                                    <Label htmlFor="template-description">Description</Label>
                                    <textarea
                                        id="template-description"
                                        rows={2}
                                        value={data.description}
                                        onChange={(event) => setData('description', event.target.value)}
                                        className="mt-1.5 w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 text-sm"
                                    />
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                    {(['top', 'bottom', 'left', 'right'] as const).map((margin) => (
                                        <div key={margin}>
                                            <Label htmlFor={`margin-${margin}`}>{margin[0].toUpperCase() + margin.slice(1)} margin (cm)</Label>
                                            <Input
                                                id={`margin-${margin}`}
                                                type="number"
                                                min={1}
                                                max={5}
                                                step={0.1}
                                                value={settings.page.margins[margin]}
                                                onChange={(event) => setMargin(margin, Number(event.target.value))}
                                                className="mt-1.5"
                                            />
                                        </div>
                                    ))}
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                                    <div>
                                        <Label htmlFor="template-font">Font</Label>
                                        <select id="template-font" value={settings.page.font} onChange={(event) => setPage('font', event.target.value as LayoutSettings['page']['font'])} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm">
                                            <option value="helvetica">Helvetica</option>
                                            <option value="computer-modern">Computer Modern</option>
                                            <option value="times">Times</option>
                                            <option value="palatino">Palatino</option>
                                        </select>
                                    </div>
                                    <div>
                                        <Label htmlFor="template-font-size">Font size</Label>
                                        <select id="template-font-size" value={settings.page.fontSize} onChange={(event) => setPage('fontSize', Number(event.target.value) as LayoutSettings['page']['fontSize'])} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm">
                                            {[10, 11, 12].map((size) => <option key={size} value={size}>{size} pt</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <Label htmlFor="template-line-spacing">Line spacing</Label>
                                        <select id="template-line-spacing" value={settings.page.lineSpacing} onChange={(event) => setPage('lineSpacing', Number(event.target.value) as LayoutSettings['page']['lineSpacing'])} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm">
                                            {[1, 1.1, 1.2, 1.5].map((spacing) => <option key={spacing} value={spacing}>{spacing}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <Label htmlFor="answer-space">Answer space per mark (cm)</Label>
                                        <Input id="answer-space" type="number" min={0} max={5} step={0.25} value={settings.page.answerSpacePerMark} onChange={(event) => setPage('answerSpacePerMark', Number(event.target.value))} className="mt-1.5" />
                                    </div>
                                    <div>
                                        <Label htmlFor="logo-height">Logo height (cm)</Label>
                                        <Input id="logo-height" type="number" min={1} max={4} step={0.1} value={settings.page.logoHeightCm} onChange={(event) => setPage('logoHeightCm', Number(event.target.value))} className="mt-1.5" />
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-4 border-t border-border pt-4">
                                    <div className="flex h-14 w-20 items-center justify-center overflow-hidden rounded-lg border border-border bg-background text-xs text-muted-text">
                                        {logoPreviewUrl ? <img src={logoPreviewUrl} alt="Selected template logo" className="h-full w-full object-contain" /> : 'UUM logo'}
                                    </div>
                                    <div className="flex-1">
                                        <Label htmlFor="template-logo" className="sr-only">Replace template logo</Label>
                                        <input id="template-logo" type="file" accept="image/png,image/jpeg" onChange={uploadLogo} className="sr-only" />
                                        <div className="flex flex-wrap items-center gap-2">
                                            <Button type="button" variant="outline" onClick={() => document.getElementById('template-logo')?.click()}>
                                                {data.logo ? 'Choose another logo' : 'Replace logo'}
                                            </Button>
                                            {template?.hasLogo && !data.logo && <span className="text-xs font-medium text-success">Custom logo saved</span>}
                                        </div>
                                        <p className="mt-1 text-xs text-muted-text">PNG or JPG, up to 2 MB. Stored privately with this template version.</p>
                                        {errors.logo && <p className="mt-1 text-sm text-danger" role="alert">{errors.logo}</p>}
                                    </div>
                                </div>
                            </section>

                            <section className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)] sm:p-6">
                                <div>
                                    <h2 className="text-lg font-semibold text-ink">Question layout</h2>
                                    <p className="mt-1 text-sm text-muted-text">Control question spacing, marks, numbering, and answer areas.</p>
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                                    <div>
                                        <Label htmlFor="question-spacing">Space before question (mm)</Label>
                                        <Input id="question-spacing" type="number" min={0} max={30} step={1} value={settings.questions.spaceBeforeQuestionMm} onChange={(event) => setQuestion('spaceBeforeQuestionMm', Number(event.target.value))} className="mt-1.5" />
                                    </div>
                                    <div>
                                        <Label htmlFor="part-spacing">Space before part (mm)</Label>
                                        <Input id="part-spacing" type="number" min={0} max={30} step={1} value={settings.questions.spaceBeforePartMm} onChange={(event) => setQuestion('spaceBeforePartMm', Number(event.target.value))} className="mt-1.5" />
                                    </div>
                                    <div>
                                        <Label htmlFor="min-answer-space">Minimum answer space (cm)</Label>
                                        <Input id="min-answer-space" type="number" min={0} max={20} step={0.5} value={settings.questions.minAnswerSpaceCm} onChange={(event) => setQuestion('minAnswerSpaceCm', Number(event.target.value))} className="mt-1.5" />
                                    </div>
                                    <div>
                                        <Label htmlFor="answer-area">Answer area</Label>
                                        <select id="answer-area" value={settings.questions.answerArea} onChange={(event) => setQuestion('answerArea', event.target.value as LayoutSettings['questions']['answerArea'])} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm">
                                            <option value="blank">Blank space</option>
                                            <option value="lines">Ruled lines</option>
                                        </select>
                                    </div>
                                    <div>
                                        <Label htmlFor="answer-line-gap">Line gap (mm)</Label>
                                        <Input id="answer-line-gap" type="number" min={2} max={30} step={1} value={settings.questions.lineGapMm} onChange={(event) => setQuestion('lineGapMm', Number(event.target.value))} className="mt-1.5" />
                                    </div>
                                    <div>
                                        <Label htmlFor="marks-position">Marks position</Label>
                                        <select id="marks-position" value={settings.questions.marksPosition} onChange={(event) => setQuestion('marksPosition', event.target.value as LayoutSettings['questions']['marksPosition'])} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm">
                                            <option value="below_right">Below, right aligned</option>
                                            <option value="inline_right">Inline, right aligned</option>
                                        </select>
                                    </div>
                                    <div>
                                        <Label htmlFor="number-style">Question number style</Label>
                                        <select id="number-style" value={settings.questions.numberStyle} onChange={(event) => setQuestion('numberStyle', event.target.value as LayoutSettings['questions']['numberStyle'])} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm">
                                            <option value="dot">1.</option>
                                            <option value="paren">(1)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <Label htmlFor="part-style">Part label style</Label>
                                        <select id="part-style" value={settings.questions.partStyle} onChange={(event) => setQuestion('partStyle', event.target.value as LayoutSettings['questions']['partStyle'])} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm">
                                            <option value="paren">a)</option>
                                            <option value="wrapped">(a)</option>
                                        </select>
                                    </div>
                                    <label className="flex min-h-10 items-center gap-2 self-end rounded-lg border border-border px-3 text-sm font-medium text-ink">
                                        <input type="checkbox" checked={settings.questions.keepTogether} onChange={(event) => setQuestion('keepTogether', event.target.checked)} className="size-4 rounded border-border text-primary" />
                                        Keep question and answer space together
                                    </label>
                                </div>
                            </section>

                            <section className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)] sm:p-6">
                                <div>
                                    <h2 className="text-lg font-semibold text-ink">Header and footer</h2>
                                    <p className="mt-1 text-sm text-muted-text">Choose, arrange, and style the information printed on each page.</p>
                                </div>
                                {renderZones('header')}
                                {renderZones('footer')}
                                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-background p-3">
                                    <span className="mr-2 text-sm text-muted-text">
                                        Selected: <strong className="text-ink">{selectedItem ? fieldLabels[settings[selectedItem.section][selectedItem.zone][selectedItem.index]?.field] ?? 'None' : 'None'}</strong>
                                    </span>
                                    {(['bold', 'italic', 'underline'] as const).map((style) => (
                                        <Button
                                            key={style}
                                            type="button"
                                            size="sm"
                                            variant={selectedStyle?.[style] ? 'default' : 'outline'}
                                            disabled={!selectedStyle}
                                            aria-pressed={selectedStyle?.[style] ?? false}
                                            onClick={() => toggleStyle(style)}
                                            className={style === 'bold' ? 'font-bold' : style === 'italic' ? 'italic' : 'underline'}
                                        >
                                            {style[0].toUpperCase() + style.slice(1)}
                                        </Button>
                                    ))}
                                    <select aria-label="Selected item size" value={selectedStyle?.size ?? 'normal'} disabled={!selectedStyle} onChange={(event) => setSelectedSize(event.target.value as TextSize)} className="h-9 rounded-lg border border-input bg-surface px-2 text-sm">
                                        <option value="small">Small</option>
                                        <option value="normal">Normal</option>
                                        <option value="large">Large</option>
                                    </select>
                                    <span className="text-xs text-muted-text">Use the up/down buttons to reorder items inside a zone.</span>
                                </div>
                            </section>

                            <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)] sm:p-6">
                                <div>
                                    <h2 className="text-lg font-semibold text-ink">Cover page</h2>
                                    <p className="mt-1 text-sm text-muted-text">Choose which cover sections appear and edit the candidate instructions.</p>
                                </div>
                                <div className="divide-y divide-border">
                                    {(Object.keys(coverLabels) as CoverToggle[]).map((key) => (
                                        <label key={key} className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-2 text-sm">
                                            <span className="font-medium text-ink">{coverLabels[key]}</span>
                                            <input
                                                type="checkbox"
                                                checked={settings.cover[key]}
                                                onChange={(event) => setCover(key, event.target.checked)}
                                                className="size-4 rounded border-border text-primary focus:ring-primary"
                                            />
                                        </label>
                                    ))}
                                </div>
                                <div className="space-y-4 border-t border-border pt-4">
                                    <div>
                                        <Label htmlFor="cover-top-banner-text">Top banner text</Label>
                                        <textarea id="cover-top-banner-text" rows={2} maxLength={300} value={settings.cover.topBannerText} onChange={(event) => setCoverText('topBannerText', event.target.value)} className="mt-1.5 w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm" />
                                    </div>
                                    <div>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <Label>Title lines</Label>
                                            <Button type="button" variant="outline" size="sm" disabled={settings.cover.titleLinesText.length >= 8} onClick={() => setData('layout_settings_json', {
                                                ...settings,
                                                cover: { ...settings.cover, titleLinesText: [...settings.cover.titleLinesText, ''] },
                                            })}>Add line</Button>
                                        </div>
                                        <div className="mt-2 space-y-2">
                                            {settings.cover.titleLinesText.map((line, index) => (
                                                <div key={index} className="flex gap-2">
                                                    <Input aria-label={`Cover title line ${index + 1}`} maxLength={300} value={line} onChange={(event) => setData('layout_settings_json', {
                                                        ...settings,
                                                        cover: { ...settings.cover, titleLinesText: settings.cover.titleLinesText.map((item, itemIndex) => itemIndex === index ? event.target.value : item) },
                                                    })} />
                                                    <button type="button" aria-label={`Remove title line ${index + 1}`} className="rounded-lg px-2 text-danger hover:bg-danger-bg" onClick={() => setData('layout_settings_json', {
                                                        ...settings,
                                                        cover: { ...settings.cover, titleLinesText: settings.cover.titleLinesText.filter((_, itemIndex) => itemIndex !== index) },
                                                    })}>×</button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <Label>Information table rows</Label>
                                            <Button type="button" variant="outline" size="sm" disabled={settings.cover.infoTableRows.length >= 8} onClick={() => setData('layout_settings_json', {
                                                ...settings,
                                                cover: { ...settings.cover, infoTableRows: [...settings.cover.infoTableRows, { label: '', value: '' }] },
                                            })}>Add row</Button>
                                        </div>
                                        <div className="mt-2 space-y-2">
                                            {settings.cover.infoTableRows.map((row, index) => (
                                                <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
                                                    <Input aria-label={`Information row ${index + 1} label`} maxLength={300} placeholder="Label" value={row.label} onChange={(event) => setData('layout_settings_json', {
                                                        ...settings,
                                                        cover: { ...settings.cover, infoTableRows: settings.cover.infoTableRows.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item) },
                                                    })} />
                                                    <Input aria-label={`Information row ${index + 1} value`} maxLength={300} placeholder="Value" value={row.value} onChange={(event) => setData('layout_settings_json', {
                                                        ...settings,
                                                        cover: { ...settings.cover, infoTableRows: settings.cover.infoTableRows.map((item, itemIndex) => itemIndex === index ? { ...item, value: event.target.value } : item) },
                                                    })} />
                                                    <button type="button" aria-label={`Remove information row ${index + 1}`} className="rounded-lg px-2 text-danger hover:bg-danger-bg" onClick={() => setData('layout_settings_json', {
                                                        ...settings,
                                                        cover: { ...settings.cover, infoTableRows: settings.cover.infoTableRows.filter((_, itemIndex) => itemIndex !== index) },
                                                    })}>×</button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <div>
                                            <Label htmlFor="cover-notice-text">Notice text</Label>
                                            <textarea id="cover-notice-text" rows={2} maxLength={300} value={settings.cover.noticeText} onChange={(event) => setCoverText('noticeText', event.target.value)} className="mt-1.5 w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm" />
                                        </div>
                                        <div>
                                            <Label htmlFor="cover-bottom-banner-text">Bottom banner text</Label>
                                            <textarea id="cover-bottom-banner-text" rows={2} maxLength={300} value={settings.cover.bottomBannerText} onChange={(event) => setCoverText('bottomBannerText', event.target.value)} className="mt-1.5 w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm" />
                                        </div>
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-ink">Candidate fields</p>
                                        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                            {([
                                                ['matricNo', 'Matric number'],
                                                ['icNo', 'Identification card number'],
                                                ['lecturerName', 'Lecturer name'],
                                                ['group', 'Group'],
                                                ['tableNo', 'Table number'],
                                            ] as const).map(([field, label]) => (
                                                <label key={field} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                                                    <input type="checkbox" checked={settings.cover.candidateBlockFields[field]} onChange={(event) => setData('layout_settings_json', {
                                                        ...settings,
                                                        cover: { ...settings.cover, candidateBlockFields: { ...settings.cover.candidateBlockFields, [field]: event.target.checked } },
                                                    })} className="size-4 rounded border-border text-primary" />
                                                    {label}
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                    <p className="text-xs text-muted-text">
                                        Placeholders: {'{course_code}'} {'{course_name}'} {'{course_name_upper}'} {'{exam_type}'} {'{semester_name}'} {'{session}'} {'{exam_date}'} {'{exam_time}'} {'{venue}'} {'{question_count}'} {'{question_count_words}'} {'{page_count}'} {'{page_count_words}'} {'{title}'}. Use **bold** for bold cover text.
                                    </p>
                                </div>
                                {settings.cover.instructions && (
                                    <div className="border-t border-border pt-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <h3 className="font-semibold text-ink">Candidate instructions</h3>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                disabled={settings.instructions.length >= 8}
                                                onClick={() => setData('layout_settings_json', {
                                                    ...settings,
                                                    instructions: [...settings.instructions, ''],
                                                })}
                                            >
                                                Add item
                                            </Button>
                                        </div>
                                        <div className="mt-3 space-y-3">
                                            {settings.instructions.map((instruction, index) => (
                                                <div key={index}>
                                                    <Label htmlFor={`instruction-${index}`}>Item {index + 1}</Label>
                                                    <div className="mt-1 flex items-start gap-2">
                                                        <textarea
                                                            id={`instruction-${index}`}
                                                            rows={2}
                                                            maxLength={300}
                                                            value={instruction}
                                                            onChange={(event) => setInstruction(index, event.target.value)}
                                                            className="min-h-10 flex-1 rounded-lg border border-input bg-surface px-3 py-2 text-sm"
                                                        />
                                                        <button
                                                            type="button"
                                                            aria-label={`Remove instruction ${index + 1}`}
                                                            disabled={settings.instructions.length <= 1}
                                                            onClick={() => setData('layout_settings_json', {
                                                                ...settings,
                                                                instructions: settings.instructions.filter((_, itemIndex) => itemIndex !== index),
                                                            })}
                                                            className="rounded-lg px-2 py-2 text-lg text-danger hover:bg-danger-bg disabled:opacity-40"
                                                        >×</button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                        <p className="mt-3 text-xs text-muted-text">Instructions support the same placeholders; bold markdown is for cover text only.</p>
                                    </div>
                                )}
                                <label className="flex items-center gap-2 border-t border-border pt-4 text-sm font-medium text-ink">
                                    <input type="checkbox" checked={data.is_approved} onChange={(event) => setData('is_approved', event.target.checked)} className="size-4 rounded border-border" />
                                    Approve this version
                                </label>
                                {Object.entries(errors).filter(([key]) => key.startsWith('layout_settings_json')).map(([key, message]) => (
                                    <p key={key} className="text-sm text-danger" role="alert">{String(message)}</p>
                                ))}
                            </section>
                        </div>

                        <aside className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-[var(--surface-shadow)] xl:sticky xl:top-24">
                            <div>
                                <h2 className="font-semibold text-ink">Live UUM paper preview</h2>
                                <p className="mt-1 text-xs leading-5 text-muted-text">White paper with black print. This approximate preview follows your current form settings.</p>
                            </div>
                            <div className="mx-auto w-full max-w-[360px] space-y-3">
                                <div
                                    className="aspect-[210/297] border border-border bg-surface shadow-[var(--surface-shadow)]"
                                    style={{
                                        fontFamily: settings.page.font === 'times' || settings.page.font === 'palatino'
                                            ? 'Georgia, serif'
                                            : settings.page.font === 'computer-modern'
                                                ? 'serif'
                                                : 'Arial, sans-serif',
                                        fontSize: `${settings.page.fontSize * 0.55}px`,
                                        lineHeight: settings.page.lineSpacing,
                                    }}
                                >
                                    <div
                                        className="mx-auto flex h-full flex-col pt-[8%] text-ink"
                                        style={{
                                                width: `${Math.max(40, 100 - ((settings.page.margins.left + settings.page.margins.right) / 21) * 100)}%`,
                                                paddingTop: `${8 + Math.max(0, settings.page.margins.top - 2.5) * 1.5}%`,
                                        }}
                                    >
                                        {settings.cover.topBanner && (
                                                <div className="mb-1 px-1 pb-1 text-[10px] font-bold">
                                                    <div>{previewRichText(settings.cover.topBannerText)}</div>
                                                </div>
                                        )}
                                        <div className="border border-border">
                                                {settings.cover.logo && (
                                                    <div className="border-b border-border px-1 py-2 text-center">
                                                        {logoPreviewUrl ? (
                                                            // Preview uploaded logo before saving this version.
                                                            <img src={logoPreviewUrl} alt="Uploaded template logo" className="mx-auto max-w-24 object-contain" style={{ height: `${settings.page.logoHeightCm * 10}px` }} />
                                                        ) : template?.hasLogo ? (
                                                            <img src={`/api/laravel/admin/templates/${template.id}/logo`} alt="Saved template logo" className="mx-auto max-w-24 object-contain" style={{ height: `${settings.page.logoHeightCm * 10}px` }} />
                                                        ) : (
                                                            <div className="text-[19px] font-black leading-none tracking-tight underline decoration-2 underline-offset-2">LOGO</div>
                                                        )}
                                                        <div className="mt-0.5 text-[5px] font-bold">Organization logo</div>
                                                    </div>
                                                )}
                                                {settings.cover.titleLines && (
                                                    <div className="border-b border-border px-1 py-1.5 text-center text-[10px] font-bold">
                                                        {settings.cover.titleLinesText.map((line, index) => <div key={index}>{previewRichText(line)}</div>)}
                                                    </div>
                                                )}
                                                {settings.cover.infoTable && (
                                                    <div className="border-b border-border px-1 py-1.5 text-[8px] font-bold">
                                                        <div className="grid grid-cols-[1.05fr_auto_2fr] gap-x-1 gap-y-1.5">
                                                            {settings.cover.infoTableRows.map((row, index) => (
                                                                <Fragment key={index}>
                                                                    <span>{previewRichText(row.label)}</span><span>:</span><span>{previewRichText(row.value)}</span>
                                                                </Fragment>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                                {settings.cover.instructions && (
                                                    <div className="border-b border-border px-1 py-1.5 text-[8px]">
                                                        <div className="mb-2 font-bold">INSTRUCTIONS :</div>
                                                        <ol className="list-decimal space-y-2 pl-4">
                                                            {settings.instructions.map((instruction, index) => (
                                                                <li key={index} className="pl-0.5">
                                                                    {previewText(instruction)}
                                                                </li>
                                                            ))}
                                                        </ol>
                                                    </div>
                                                )}
                                                {settings.cover.candidateBlock && (
                                                    <div className="space-y-2 border-b border-border px-1.5 py-2 text-[8px] font-bold">
                                                        {settings.cover.candidateBlockFields.matricNo && <div>MATRIC NO.: <span className="inline-block w-20 border-b border-border" /></div>}
                                                        {settings.cover.candidateBlockFields.icNo && <div>IDENTIFICATION CARD NO.: <span className="inline-block w-28 border-b border-border" /></div>}
                                                        {settings.cover.candidateBlockFields.lecturerName && <div>LECTURER NAME: <span className="inline-block w-28 border-b border-border" /></div>}
                                                        {settings.cover.candidateBlockFields.group && <div>GROUP: <span className="inline-block w-12 border-b border-border" /></div>}
                                                        {settings.cover.candidateBlockFields.tableNo && <div>TABLE NO.: <span className="inline-block w-12 border-b border-border" /></div>}
                                                    </div>
                                                )}
                                                {settings.cover.notice && (
                                                    <div className="px-1 py-1 text-center text-[9px] font-bold">
                                                        {previewRichText(settings.cover.noticeText)}
                                                    </div>
                                                )}
                                        </div>
                                    </div>
                                    {settings.cover.bottomBanner && <div className="pt-1 text-center text-[10px] font-bold text-ink">{previewRichText(settings.cover.bottomBannerText)}</div>}
                                </div>

                                <div
                                    className="aspect-[210/297] border border-border bg-surface p-2 shadow-[var(--surface-shadow)]"
                                    style={{
                                        fontFamily: settings.page.font === 'times' || settings.page.font === 'palatino'
                                            ? 'Georgia, serif'
                                            : settings.page.font === 'computer-modern'
                                                ? 'serif'
                                                : 'Arial, sans-serif',
                                        fontSize: `${settings.page.fontSize * 0.5}px`,
                                        lineHeight: settings.page.lineSpacing,
                                    }}
                                >
                                    <div
                                        className="flex h-full flex-col text-ink"
                                        style={{
                                            paddingTop: `${Math.max(5, settings.page.margins.top * 2.5)}px`,
                                            paddingBottom: `${Math.max(5, settings.page.margins.bottom * 2.5)}px`,
                                            paddingLeft: `${Math.max(5, settings.page.margins.left * 2.5)}px`,
                                            paddingRight: `${Math.max(5, settings.page.margins.right * 2.5)}px`,
                                        }}
                                    >
                                        <div className="grid grid-cols-3 border-b border-border pb-1 text-[6px]">
                                            <div className="flex flex-col items-start">{previewZone(settings.header.left)}</div>
                                            <div className="flex flex-col items-center">{previewZone(settings.header.center)}</div>
                                            <div className="flex flex-col items-end">{previewZone(settings.header.right)}</div>
                                        </div>
                                        <div className="flex-1 pt-3">
                                            <div className="font-bold">PROGRAMMING CONCEPTS (27 MARKS)</div>
                                            <div className="mb-2">INSTRUCTION: Answer all questions.</div>
                                            <div style={{ marginTop: `${settings.questions.spaceBeforeQuestionMm * 0.35}px` }}>
                                                <div className="flex justify-between gap-1">
                                                    <span>{settings.questions.numberStyle === 'paren' ? '(1)' : '1.'} Explain what a variable stores.</span>
                                                    {settings.questions.marksPosition === 'inline_right' && <b>(3 marks)</b>}
                                                </div>
                                                {settings.questions.marksPosition === 'below_right' && <div className="text-right font-bold">(3 marks)</div>}
                                                <div className="pl-3" style={{ marginTop: `${settings.questions.spaceBeforePartMm * 0.35}px` }}>
                                                    <div>{settings.questions.partStyle === 'wrapped' ? '(a)' : 'a)'} Give one example.</div>
                                                </div>
                                                <div
                                                    className={settings.questions.answerArea === 'lines' ? 'mt-1 border-t border-dotted border-input-border' : ''}
                                                    style={{
                                                        height: `${Math.max(settings.questions.minAnswerSpaceCm, settings.page.answerSpacePerMark * 3) * 4}px`,
                                                        backgroundSize: settings.questions.answerArea === 'lines' ? `100% ${Math.max(2, settings.questions.lineGapMm * 0.35)}px` : undefined,
                                                        backgroundImage: settings.questions.answerArea === 'lines' ? 'linear-gradient(to bottom, transparent calc(100% - 1px), #94a3b8 1px)' : undefined,
                                                    }}
                                                />
                                            </div>
                                            <div className="mt-2">
                                                2. Trace the loop and write its final total.
                                                <pre className="mt-1 whitespace-pre-wrap font-mono">{'total = 0; for each item: total += item'}</pre>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-3 border-t border-border pt-1 text-[6px]">
                                            <div className="flex flex-col items-start">{previewZone(settings.footer.left)}</div>
                                            <div className="flex flex-col items-center">{previewZone(settings.footer.center)}</div>
                                            <div className="flex flex-col items-end">{previewZone(settings.footer.right)}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <p className="text-center text-xs text-muted-text">Page 1 shows the cover. Page 2 shows the live header, footer, margin, type, and answer-space layout. This guide is approximate, not the final PDF.</p>
                            {template && template.versions.length > 0 && (
                                <div className="border-t border-border pt-4">
                                    <h3 className="text-sm font-semibold text-ink">Version history</h3>
                                    <ol className="mt-2 max-h-40 divide-y divide-border overflow-y-auto">
                                        {template.versions.map((version) => (
                                            <li key={version.number} className="flex flex-wrap justify-between gap-2 py-2 text-xs">
                                                <span>Version {version.number}{version.isApproved ? ' · Approved' : ' · Unapproved'}</span>
                                                <span className="text-muted-text">{version.createdAt ?? 'Date unavailable'}{version.creator ? ` · ${version.creator}` : ''}</span>
                                            </li>
                                        ))}
                                    </ol>
                                </div>
                            )}
                        </aside>
                    </div>
                </form>

            </div>
        </main>
    );
}
