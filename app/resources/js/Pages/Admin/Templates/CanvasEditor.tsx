import { useEffect, useMemo, useReducer, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CanvasElementContent, MM_TO_PX, type CanvasElement } from '@/Pages/Admin/Templates/CanvasElementView';

const HISTORY_LIMIT = 50;
const PLACEHOLDERS = [
    'course_code',
    'course_name',
    'course_name_upper',
    'exam_type',
    'semester_name',
    'session',
    'exam_date',
    'exam_time',
    'venue',
    'question_count',
    'question_count_words',
    'page_count',
    'page_count_words',
    'title',
    'page',
    'total_pages',
] as const;

type CanvasName = 'cover' | 'inner';
export type CanvasDocument = {
    schema: 3;
    page: {
        margins: { top: number; bottom: number; left: number; right: number };
        font: 'helvetica' | 'computer-modern' | 'times' | 'palatino' | 'courier' | 'lmodern';
        fontSize: number;
        lineSpacing: number;
        answerSpacePerMark: number;
        logoHeightCm: number;
    };
    questions: {
        spaceBeforeQuestionMm: number;
        spaceBeforePartMm: number;
        questionNumberGapMm: number;
        minAnswerSpaceCm: number;
        answerArea: 'blank' | 'lines';
        lineGapMm: number;
        marksPosition: 'below_right' | 'inline_right';
        numberStyle: 'dot' | 'paren';
        partStyle: 'paren' | 'wrapped';
        keepTogether: boolean;
    };
    instructions: string[];
    cover: { elements: CanvasElement[] };
    inner: { elements: CanvasElement[] };
    logo_path?: string;
};

type History = {
    past: CanvasDocument[];
    present: CanvasDocument;
    future: CanvasDocument[];
};

type HistoryAction = { type: 'commit'; document: CanvasDocument } | { type: 'undo' } | { type: 'redo' };

function historyReducer(state: History, action: HistoryAction): History {
    if (action.type === 'undo') {
        if (state.past.length === 0) return state;
        return {
            past: state.past.slice(0, -1),
            present: state.past[state.past.length - 1],
            future: [state.present, ...state.future],
        };
    }
    if (action.type === 'redo') {
        if (state.future.length === 0) return state;
        return {
            past: [...state.past, state.present].slice(-HISTORY_LIMIT),
            present: state.future[0],
            future: state.future.slice(1),
        };
    }
    if (JSON.stringify(action.document) === JSON.stringify(state.present)) return state;
    return {
        past: [...state.past, state.present].slice(-HISTORY_LIMIT),
        present: action.document,
        future: [],
    };
}

type Props = {
    initialDocument: CanvasDocument;
    starterSettings: CanvasDocument;
    csrfToken: string;
    onDocumentChange: (document: CanvasDocument) => void;
    onImageUpload: (file: File) => Promise<string>;
    onPreview: () => void;
    onSave: () => void;
    onSaveAndActivate?: () => void;
    saving: boolean;
    previewing: boolean;
    templateName: string;
    templateCode: string;
    templateDescription: string;
    editableTemplateCode: boolean;
    onTemplateNameChange: (value: string) => void;
    onTemplateCodeChange: (value: string) => void;
    onTemplateDescriptionChange: (value: string) => void;
    hasUnsavedChanges: boolean;
    versionStatus: string | null;
    saveLabel: string;
    onBack: () => void;
};

const iconPaths: Record<string, string> = {
    back: 'M19 12H5m7 7-7-7 7-7',
    undo: 'M9 14 4 9l5-5M4 9h9a7 7 0 1 1-7 7',
    redo: 'm15 14 5-5-5-5m5 5h-9a7 7 0 1 0 7 7',
    bold: 'M7 5h6a4 4 0 0 1 0 8H7zm0 8h7a4 4 0 0 1 0 8H7z',
    italic: 'M14 4h6M4 20h6M15 4 9 20',
    underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 21h14',
    left: 'M4 6h16M4 10h10M4 14h16M4 18h10',
    center: 'M4 6h16M7 10h10M4 14h16M7 18h10',
    right: 'M4 6h16M10 10h10M4 14h16M10 18h10',
    justify: 'M4 6h16M4 10h16M4 14h16M4 18h16',
    lock: 'M6 10h12v10H6zM9 10V7a3 3 0 0 1 6 0v3',
    unlock: 'M6 10h12v10H6zM9 10V7a3 3 0 0 1 5.5-1.5',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    position: 'M4 4h6v6H4zM14 14h6v6h-6zM10 7h7v7',
    layers: 'm12 3 9 5-9 5-9-5 9-5zm-9 9 9 5 9-5m-18 5 9 5 9-5',
    align: 'M4 5h16M4 19h16M8 9v6h8V9z',
    distribute: 'M4 4v16M20 4v16M8 7h8M8 12h8M8 17h8',
    duplicate: 'M8 8h12v12H8zM4 16V4h12',
    delete: 'M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3',
    page: 'M5 3h14v18H5zM8 7h8M8 11h8M8 15h5',
    settings: 'M10 2.8h4l.6 2.1a7.2 7.2 0 0 1 1.6.9l2.1-.6 2 3.5-1.5 1.5v2l1.5 1.5-2 3.5-2.1-.6a7.2 7.2 0 0 1-1.6.9l-.6 2.1h-4l-.6-2.1a7.2 7.2 0 0 1-1.6-.9l-2.1.6-2-3.5 1.5-1.5v-2L3.7 8.7l2-3.5 2.1.6a7.2 7.2 0 0 1 1.6-.9L10 2.8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    image: 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M9 8h.01',
    text: 'M4 6h16M12 6v14m-5 0h10',
    shape: 'M4 4h16v16H4z',
    block: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    close: 'm6 6 12 12M18 6 6 18',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    expand: 'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3',
    collapse: 'M8 3v5H3m18 0h-5V3m-8 18v-5H3m18 0h-5v5',
    replace: 'M20 7h-9m0 0 3-3m-3 3 3 3M4 17h9m0 0-3-3m3 3-3 3',
    snap: 'M4 7V4h3m10 0h3v3m0 10v3h-3M7 20H4v-3m3-5h10M12 7v10',
    grid: 'M4 4h16v16H4zM4 10h16M4 16h16M10 4v16M16 4v16',
    margins: 'M4 4h16v16H4zM7 7h10v10H7z',
    guides: 'M4 12h16M12 4v16M6 6l12 12M18 6 6 18',
};

function EditorIcon({ name }: { name: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0">
            <path d={iconPaths[name] ?? iconPaths.shape} />
        </svg>
    );
}

function EditorIconButton({
    icon,
    label,
    onClick,
    pressed,
    disabled,
    title,
}: {
    icon: string;
    label: string;
    onClick: () => void;
    pressed?: boolean;
    disabled?: boolean;
    title?: string;
}) {
    return (
        <button
            type="button"
            aria-label={label}
            aria-pressed={pressed}
            title={title ?? label}
            onClick={onClick}
            disabled={disabled}
            className={classNames(
                'inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-transparent text-ink transition-colors duration-150 hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40',
                pressed && 'border-border bg-primary-tint text-primary',
            )}
        >
            <EditorIcon name={icon} />
        </button>
    );
}

type Gesture = {
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startElement: CanvasElement;
    latest: CanvasElement;
    startElements: CanvasElement[];
    latestElements: CanvasElement[];
    mode: 'move' | 'resize';
    handle?: string;
    guides: { x?: number; y?: number };
};

type StarterBlock = { label: string; canvas: CanvasName; ids: string[] };

const STARTER_BLOCKS: StarterBlock[] = [
    { label: 'Top banner', canvas: 'cover', ids: ['cover-top-banner', 'cover-top-confidential'] },
    { label: 'Title', canvas: 'cover', ids: ['cover-title'] },
    {
        label: 'Info table',
        canvas: 'cover',
        ids: ['cover-info-label-1', 'cover-info-colon-1', 'cover-info-value-1', 'cover-info-label-2', 'cover-info-colon-2', 'cover-info-value-2', 'cover-info-label-3', 'cover-info-colon-3', 'cover-info-value-3', 'cover-info-label-4', 'cover-info-colon-4', 'cover-info-value-4'],
    },
    { label: 'Instructions', canvas: 'cover', ids: ['cover-instructions-heading', 'cover-instructions'] },
    {
        label: 'Candidate block',
        canvas: 'cover',
        ids: ['cover-matric-label', 'cover-matric-underline', 'cover-matric-words', 'cover-matric-boxes', 'cover-matric-numbers', 'cover-ic-label', 'cover-ic-boxes-first', 'cover-ic-boxes-middle', 'cover-ic-boxes-last', 'cover-lecturer-label', 'cover-lecturer-underline', 'cover-group-label', 'cover-group-box', 'cover-table-label', 'cover-table-boxes'],
    },
    { label: 'Notice', canvas: 'cover', ids: ['cover-notice'] },
    { label: 'Bottom banner', canvas: 'cover', ids: ['cover-bottom-banner'] },
    { label: 'Header text', canvas: 'inner', ids: ['inner-course-header'] },
    { label: 'Page number footer', canvas: 'inner', ids: ['inner-page-number'] },
];

const TEXT_PRESETS = [
    { label: 'Heading', content: 'Heading', size: 24, bold: true, w: 90, h: 14 },
    { label: 'Subheading', content: 'Subheading', size: 16, bold: true, w: 90, h: 11 },
    { label: 'Body text', content: 'Add your text here', size: 11, bold: false, w: 75, h: 16 },
    { label: 'Custom text', content: 'New text', size: 11, bold: false, w: 60, h: 10 },
];

function uniqueId(): string {
    return globalThis.crypto?.randomUUID?.() ?? `canvas-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function elementArray(document: CanvasDocument, canvas: CanvasName): CanvasElement[] {
    return document[canvas].elements;
}

function isInInnerBand(element: CanvasElement, document: CanvasDocument): boolean {
    const headerEnd = document.page.margins.top * 10;
    const footerStart = 297 - document.page.margins.bottom * 10;
    const bottom = element.y + element.h;
    return bottom <= headerEnd + 0.001 || element.y >= footerStart - 0.001;
}

function initialElement(type: CanvasElement['type'], x: number, y: number, content?: string): CanvasElement {
    const common = { id: uniqueId(), type, x, y, locked: false, hidden: false };
    if (type === 'text') {
        const preset = TEXT_PRESETS.find((item) => item.content === content) ?? TEXT_PRESETS[3];
        return {
            ...common,
            w: preset.w,
            h: preset.h,
            content: content ?? preset.content,
            font: 'times',
            size: preset.size,
            bold: preset.bold,
            italic: false,
            underline: false,
            color: '#000000',
            align: 'left',
            valign: 'top',
            lineHeight: preset.size * 1.2,
        };
    }
    if (type === 'image') {
        return { ...common, w: 50, h: 30, assetId: 'uum-logo' };
    }
    if (type === 'rect') {
        return { ...common, w: 55, h: 30, strokeWidth: 1, strokeColor: '#000000', fill: null };
    }
    if (type === 'line') {
        return { ...common, w: 60, h: 1, orientation: 'horizontal', strokeWidth: 1, strokeColor: '#000000' };
    }
    return { ...common, w: 54, h: 8, count: 6, cellW: 8, cellH: 8, gap: 1, strokeWidth: 0.5 };
}

function textOverflow(element: CanvasElement): boolean {
    if (element.type !== 'text' || !element.content) return false;
    const size = element.size ?? 11;
    const lineHeight = element.lineHeight ?? size * 1.2;
    const charsPerLine = Math.max(1, Math.floor((element.w * 72 / 25.4) / (size * 0.55)));
    const linesAvailable = Math.max(1, Math.floor((element.h * 72 / 25.4) / lineHeight));
    const lines = element.content.split('\n').reduce((count, line) => count + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
    return lines > linesAvailable;
}

function classNames(...values: Array<string | false | undefined>): string {
    return values.filter(Boolean).join(' ');
}

export default function CanvasEditor({
    initialDocument,
    starterSettings,
    csrfToken,
    onDocumentChange,
    onImageUpload,
    onPreview,
    onSave,
    onSaveAndActivate,
    saving,
    previewing,
    templateName,
    templateCode,
    templateDescription,
    editableTemplateCode,
    onTemplateNameChange,
    onTemplateCodeChange,
    onTemplateDescriptionChange,
    hasUnsavedChanges,
    versionStatus,
    saveLabel,
    onBack,
}: Props) {
    const [history, dispatch] = useReducer(historyReducer, {
        past: [],
        present: initialDocument,
        future: [],
    });
    const document = history.present;
    const [canvas, setCanvas] = useState<CanvasName>('cover');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
    const [leftTab, setLeftTab] = useState<'elements' | 'text' | 'shapes' | 'images' | 'blocks' | 'layers' | null>('elements');
    const [toolbarPopover, setToolbarPopover] = useState<string | null>(null);
    const [showShortcuts, setShowShortcuts] = useState(false);
    const [zoom, setZoom] = useState(1);
    const zoomModeRef = useRef<'fit' | 'manual'>('fit');
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [snapEnabled, setSnapEnabled] = useState(true);
    const [gridEnabled, setGridEnabled] = useState(false);
    const [marginsEnabled, setMarginsEnabled] = useState(true);
    const [guidesEnabled, setGuidesEnabled] = useState(true);
    const [notice, setNotice] = useState('');
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editText, setEditText] = useState('');
    const [propertyText, setPropertyText] = useState('');
    const [colorDraft, setColorDraft] = useState('#000000');
    const [imageBusy, setImageBusy] = useState(false);
    const textEditorRef = useRef<HTMLTextAreaElement>(null);
    const pageRef = useRef<HTMLDivElement>(null);
    const toolbarRef = useRef<HTMLDivElement>(null);
    const editorRef = useRef<HTMLDivElement>(null);
    const canvasSectionRef = useRef<HTMLElement>(null);
    const gestureRef = useRef<Gesture | null>(null);
    const marqueeStartRef = useRef<{ pointerId: number; x: number; y: number; additive: boolean } | null>(null);
    const clipboardRef = useRef<CanvasElement[]>([]);
    const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
    const [gesture, setGesture] = useState<Gesture | null>(null);

    useEffect(() => onDocumentChange(document), [document, onDocumentChange]);

    const getFitZoom = () => {
        const panelWidth = canvasSectionRef.current?.clientWidth ?? window.innerWidth - 420;
        const availableWidth = Math.max(360, panelWidth - 80);
        return Math.max(0.25, Math.min(3, availableWidth / (210 * MM_TO_PX)));
    };

    useEffect(() => {
        const fit = () => {
            if (zoomModeRef.current === 'fit') setZoom(getFitZoom());
        };
        fit();
        window.addEventListener('resize', fit);
        const observer = canvasSectionRef.current ? new ResizeObserver(fit) : null;
        if (canvasSectionRef.current) observer?.observe(canvasSectionRef.current);
        return () => {
            window.removeEventListener('resize', fit);
            observer?.disconnect();
        };
    }, []);

    useEffect(() => {
        const updateFullscreenState = () => setIsFullscreen(window.document.fullscreenElement === editorRef.current);
        window.document.addEventListener('fullscreenchange', updateFullscreenState);
        return () => window.document.removeEventListener('fullscreenchange', updateFullscreenState);
    }, []);

    const elements = elementArray(document, canvas);
    const selected = elements.find((element) => element.id === selectedId) ?? null;
    const selectedElements = elements.filter((element) => selectedIds.includes(element.id));
    const editingSelectedGroup = Boolean(selected?.groupId && editingGroupId === selected.groupId);
    const effectiveElement = gesture?.latest.id === selectedId
        ? gesture.latest
        : selected ?? elements[0] ?? initialElement('text', 0, 0);
    const pageWidth = 210 * MM_TO_PX;
    const scaledWidth = pageWidth * zoom;
    const scaledHeight = 297 * MM_TO_PX * zoom;
    const imageLibrary = useMemo(() => {
        const ids = new Set(['uum-logo']);
        for (const page of ['cover', 'inner'] as const) {
            document[page].elements.forEach((element) => {
                if (element.type === 'image' && element.assetId) ids.add(element.assetId);
            });
        }
        return [...ids];
    }, [document]);

    useEffect(() => {
        setPropertyText(selected?.type === 'text' ? selected.content ?? '' : '');
    }, [selectedId, selected?.content, selected?.type]);

    useEffect(() => {
        if (!toolbarPopover) return;
        const closeOnOutsideClick = (event: MouseEvent) => {
            if (event.target instanceof Node && !toolbarRef.current?.contains(event.target)) setToolbarPopover(null);
        };
        window.document.addEventListener('mousedown', closeOnOutsideClick);
        return () => window.document.removeEventListener('mousedown', closeOnOutsideClick);
    }, [toolbarPopover]);

    const commit = (next: CanvasDocument) => dispatch({ type: 'commit', document: next });
    const selectElement = (id: string | null, additive = false) => {
        if (id === null) {
            setSelectedId(null);
            if (!additive) setSelectedIds([]);
            return;
        }
        if (additive) {
            const nextIds = selectedIds.includes(id)
                ? selectedIds.filter((item) => item !== id)
                : [...selectedIds, id];
            setSelectedIds(nextIds);
            setSelectedId(selectedIds.includes(id) ? nextIds[nextIds.length - 1] ?? null : id);
            return;
        }
        setSelectedId(id);
        setSelectedIds([id]);
    };
    const mutateSelected = (changes: Partial<CanvasElement>) => {
        const targets = selectedElements.filter((element) => !element.locked);
        if (targets.length === 0) return;
        const updated = targets.map((element) => ({ ...element, ...changes }));
        if (updated.some((next) => next.x < 0 || next.y < 0 || next.w < 1 || next.h < 1 || next.x + next.w > 210 || next.y + next.h > 297)) {
            setNotice('Element dimensions must remain within the A4 page.');
            return;
        }
        if (canvas === 'inner' && updated.some((next) => !isInInnerBand(next, document))) {
            setNotice('Inner-page elements must stay entirely inside the header or footer band.');
            return;
        }
        const changesById = new Map(updated.map((element) => [element.id, element]));
        commit({
            ...document,
            [canvas]: {
                elements: elements.map((element) => changesById.get(element.id) ?? element),
            },
        });
        setNotice('');
    };

    const freePosition = (width: number, height: number): { x: number; y: number } => {
        const headerEnd = document.page.margins.top * 10;
        const footerStart = 297 - document.page.margins.bottom * 10;
        const bands = canvas === 'cover' ? [[0, 297]] : [[0, headerEnd], [footerStart, 297]];
        for (const [bandStart, bandEnd] of bands) {
            for (let y = Math.ceil(bandStart / 5) * 5; y + height <= bandEnd; y += 5) {
                for (let x = 5; x + width <= 205; x += 5) {
                    const overlaps = elements.some((element) => !element.hidden
                        && x < element.x + element.w
                        && x + width > element.x
                        && y < element.y + element.h
                        && y + height > element.y);
                    if (!overlaps) return { x, y };
                }
            }
        }

        return { x: 5, y: canvas === 'inner' ? Math.max(0, headerEnd - height) : 5 };
    };

    const addElement = (type: CanvasElement['type'], content?: string, assetId?: string, at?: { x: number; y: number }) => {
        const size = initialElement(type, 0, 0, content);
        const position = at ?? freePosition(size.w, size.h);
        const element = initialElement(type, position.x, position.y, content);
        if (assetId) element.assetId = assetId;
        if (canvas === 'inner') {
            const headerEnd = document.page.margins.top * 10;
            const footerStart = 297 - document.page.margins.bottom * 10;
            const bandHeight = Math.max(headerEnd, 297 - footerStart);
            element.h = Math.min(element.h, bandHeight);
            if (at) {
                if (!isInInnerBand(element, document)) {
                    setNotice('Drop inner-page elements inside the header or footer band.');
                    return;
                }
            } else {
                element.y = Math.max(0, headerEnd - element.h);
            }
            element.x = Math.min(210 - element.w, Math.max(0, element.x));
        }
        commit({ ...document, [canvas]: { elements: [...elements, element] } });
        selectElement(element.id);
        setNotice('');
    };

    const duplicateSelected = () => {
        if (!selected || selected.locked) return;
        if (selectedIds.length > 1 || selected.groupId) {
            copySelection();
            pasteSelection();
            return;
        }
        const copy = { ...selected, id: uniqueId(), x: Math.min(210 - selected.w, selected.x + 5), y: Math.min(297 - selected.h, selected.y + 5) };
        if (canvas === 'inner' && !isInInnerBand(copy, document)) {
            setNotice('The duplicate would extend outside the header or footer band.');
            return;
        }
        commit({ ...document, [canvas]: { elements: [...elements, copy] } });
        selectElement(copy.id);
    };

    const reorderSelection = (direction: 'forward' | 'backward' | 'front' | 'back') => {
        const selectedSet = new Set(selectedIds);
        if (selectedSet.size === 0) return;
        const ordered = [...elements];
        if (direction === 'front') {
            const moving = ordered.filter((element) => selectedSet.has(element.id));
            const rest = ordered.filter((element) => !selectedSet.has(element.id));
            commit({ ...document, [canvas]: { elements: [...rest, ...moving] } });
            return;
        }
        if (direction === 'back') {
            const moving = ordered.filter((element) => selectedSet.has(element.id));
            const rest = ordered.filter((element) => !selectedSet.has(element.id));
            commit({ ...document, [canvas]: { elements: [...moving, ...rest] } });
            return;
        }
        if (direction === 'forward') {
            for (let index = ordered.length - 2; index >= 0; index--) {
                if (selectedSet.has(ordered[index].id) && !selectedSet.has(ordered[index + 1].id)) {
                    [ordered[index], ordered[index + 1]] = [ordered[index + 1], ordered[index]];
                }
            }
        } else {
            for (let index = 1; index < ordered.length; index++) {
                if (selectedSet.has(ordered[index].id) && !selectedSet.has(ordered[index - 1].id)) {
                    [ordered[index], ordered[index - 1]] = [ordered[index - 1], ordered[index]];
                }
            }
        }
        commit({ ...document, [canvas]: { elements: ordered } });
    };

    const toggleGroup = () => {
        if (selectedIds.length < 2) {
            const group = selected?.groupId;
            if (!group) return;
            const members = elements.filter((element) => element.groupId === group).map((element) => element.id);
            commit({ ...document, [canvas]: { elements: elements.map((element) => element.groupId === group ? { ...element, groupId: null } : element) } });
            setSelectedIds(members);
            setSelectedId(members[0] ?? null);
            return;
        }
        const groupId = uniqueId();
        const ids = new Set(selectedIds);
        commit({
            ...document,
            [canvas]: { elements: elements.map((element) => ids.has(element.id) ? { ...element, groupId } : element) },
        });
    };

    const copySelection = () => {
        if (selectedElements.length === 0) return;
        const groupIds = new Set(selectedElements.map((element) => element.groupId).filter((id): id is string => Boolean(id)));
        clipboardRef.current = elements
            .filter((element) => selectedIds.includes(element.id) || Boolean(element.groupId && groupIds.has(element.groupId)))
            .map((element) => ({ ...element }));
        setNotice(`${clipboardRef.current.length} element${clipboardRef.current.length === 1 ? '' : 's'} copied.`);
    };

    const pasteSelection = () => {
        if (clipboardRef.current.length === 0) return;
        const groupIds = new Map<string, string>();
        const copies = clipboardRef.current.map((element) => {
            const groupId = element.groupId
                ? (groupIds.get(element.groupId) ?? (() => {
                    const id = uniqueId();
                    groupIds.set(element.groupId!, id);
                    return id;
                })())
                : null;
            let x = Math.min(210 - element.w, Math.max(0, element.x + 5));
            let y = Math.min(297 - element.h, Math.max(0, element.y + 5));
            if (canvas === 'inner' && !isInInnerBand({ ...element, x, y }, document)) {
                y = Math.max(0, document.page.margins.top * 10 - element.h);
            }
            return { ...element, id: uniqueId(), x, y, locked: false, groupId };
        });
        if (canvas === 'inner' && copies.some((element) => !isInInnerBand(element, document))) {
            setNotice('These elements do not fit inside the inner-page header or footer band.');
            return;
        }
        commit({ ...document, [canvas]: { elements: [...elements, ...copies] } });
        setSelectedIds(copies.map((element) => element.id));
        setSelectedId(copies[copies.length - 1]?.id ?? null);
        setNotice('');
    };

    const insertStarterBlock = (block: StarterBlock) => {
        const starterElements = starterSettings[block.canvas].elements
            .filter((element) => block.ids.includes(element.id));
        if (starterElements.length === 0) {
            setNotice(`The ${block.label.toLowerCase()} block is unavailable in the starter.`);
            return;
        }
        if (canvas !== block.canvas) {
            setNotice(`${block.label} is available on the ${block.canvas === 'cover' ? 'Cover' : 'Inner pages'} tab.`);
            return;
        }

        const existingById = new Map(elements.filter((element) => block.ids.includes(element.id)).map((element) => [element.id, element]));
        const templateElements = block.label === 'Candidate block'
            ? starterElements.map((element) => existingById.get(element.id) ?? element)
            : starterElements;

        const groupId = uniqueId();
        const requestedOffset = nextBlockOffset();
        const minX = Math.min(...templateElements.map((element) => element.x));
        const maxX = Math.max(...templateElements.map((element) => element.x + element.w));
        const minY = Math.min(...templateElements.map((element) => element.y));
        const maxY = Math.max(...templateElements.map((element) => element.y + element.h));
        const offset = {
            x: Math.max(-minX, Math.min(210 - maxX, requestedOffset.x)),
            y: Math.max(-minY, Math.min(297 - maxY, requestedOffset.y)),
        };
        const copies = templateElements.map((element) => ({
            ...element,
            id: uniqueId(),
            x: element.x + offset.x,
            y: element.y + offset.y,
            groupId,
            locked: false,
            hidden: false,
        }));
        if (canvas === 'inner' && copies.some((element) => !isInInnerBand(element, document))) {
            setNotice('The starter block does not fit inside the current header or footer band.');
            return;
        }
        commit({ ...document, [canvas]: { elements: [...elements, ...copies] } });
        setSelectedIds(copies.map((element) => element.id));
        setSelectedId(copies[copies.length - 1]?.id ?? null);
    };

    const nextBlockOffset = (): { x: number; y: number } => {
        const index = Math.floor(elements.length / 2) % 8;
        return canvas === 'cover'
            ? { x: index * 2, y: index * 3 }
            : { x: 0, y: 0 };
    };

    const deleteSelected = () => {
        const deletable = new Set(selectedElements.filter((element) => !element.locked).map((element) => element.id));
        if (deletable.size === 0) return;
        commit({ ...document, [canvas]: { elements: elements.filter((element) => !deletable.has(element.id)) } });
        selectElement(null);
    };

    const toggleSelectedLock = () => {
        if (selectedElements.length === 0) return;
        const lock = selectedElements.some((element) => !element.locked);
        const ids = new Set(selectedElements.map((element) => element.id));
        commit({
            ...document,
            [canvas]: {
                elements: elements.map((element) => ids.has(element.id) ? { ...element, locked: lock } : element),
            },
        });
    };

    const addUploadedImage = async (file: File, replaceId?: string) => {
        setImageBusy(true);
        setNotice('');
        try {
            const assetId = await onImageUpload(file);
            if (replaceId) {
                commit({
                    ...document,
                    [canvas]: {
                        elements: elements.map((element) => element.id === replaceId ? { ...element, assetId } : element),
                    },
                });
            } else {
                addElement('image', undefined, assetId);
            }
        } catch (error) {
            setNotice(error instanceof Error ? error.message : 'The image upload failed.');
        } finally {
            setImageBusy(false);
        }
    };

    const beginGesture = (
        event: ReactPointerEvent<HTMLElement>,
        element: CanvasElement,
        mode: 'move' | 'resize',
        handle?: string,
    ) => {
        event.preventDefault();
        event.stopPropagation();
        if (event.altKey && mode === 'move') {
            const page = pageRef.current;
            if (page) {
                const rect = page.getBoundingClientRect();
                const x = (event.clientX - rect.left) / (MM_TO_PX * zoom);
                const y = (event.clientY - rect.top) / (MM_TO_PX * zoom);
                const overlapping = [...elements].reverse().filter((item) => !item.hidden
                    && x >= item.x && x <= item.x + item.w
                    && y >= item.y && y <= item.y + item.h);
                const currentIndex = overlapping.findIndex((item) => item.id === element.id);
                const next = overlapping[(currentIndex + 1) % overlapping.length];
                if (next) selectElement(next.id);
            }
            return;
        }
        if (event.shiftKey && mode === 'move') {
            selectElement(element.id, true);
            return;
        }
        if (!selectedIds.includes(element.id)) selectElement(element.id);
        if (element.locked) {
            setNotice('Unlock this element before moving or resizing it.');
            return;
        }
        const page = pageRef.current;
        if (!page) return;
        page.setPointerCapture(event.pointerId);
        const moveGroup = !(element.groupId && editingGroupId === element.groupId);
        const selectedForMove = !moveGroup
            ? [element]
            : selectedIds.includes(element.id) ? selectedElements : [element];
        const groupIds = new Set(selectedForMove.map((item) => item.groupId).filter((id): id is string => Boolean(id)));
        const startElements = mode === 'move'
            ? elements.filter((item) => selectedForMove.some((selectedItem) => selectedItem.id === item.id)
                || (moveGroup && Boolean(item.groupId && groupIds.has(item.groupId)))).filter((item) => !item.locked)
            : [element];
        const nextGesture: Gesture = {
            pointerId: event.pointerId,
            startClientX: event.clientX,
            startClientY: event.clientY,
            startElement: element,
            latest: element,
            startElements,
            latestElements: startElements,
            mode,
            handle,
            guides: {},
        };
        gestureRef.current = nextGesture;
        setGesture(nextGesture);
        setNotice('');
    };

    const snapAxis = (
        value: number,
        size: number,
        axis: 'x' | 'y',
        currentId: string,
        moving: boolean,
    ): { value: number; guide?: number } => {
        const pageSize = axis === 'x' ? 210 : 297;
        const marginStart = (axis === 'x' ? document.page.margins.left : document.page.margins.top) * 10;
        const marginEnd = pageSize - (axis === 'x' ? document.page.margins.right : document.page.margins.bottom) * 10;
        const targets = [0, pageSize / 2, pageSize, marginStart, marginEnd];
        elements.forEach((element) => {
            if (element.id === currentId || element.hidden) return;
            const start = axis === 'x' ? element.x : element.y;
            const extent = axis === 'x' ? element.w : element.h;
            targets.push(start, start + extent / 2, start + extent);
        });
        const edges = moving ? [value, value + size / 2, value + size] : [value, value + size];
        let best: { adjustment: number; guide: number } | null = null;
        const threshold = 6 / (MM_TO_PX * zoom);
        for (const edge of edges) {
            for (const target of targets) {
                const adjustment = target - edge;
                if (Math.abs(adjustment) <= threshold && (!best || Math.abs(adjustment) < Math.abs(best.adjustment))) {
                    best = { adjustment, guide: target };
                }
            }
        }
        if (best) return { value: value + best.adjustment, guide: best.guide };
        if (gridEnabled) {
            const gridValue = Math.round(value / 5) * 5;
            if (Math.abs(gridValue - value) <= threshold) return { value: gridValue };
        }
        return { value };
    };

    const onPagePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
        const active = gestureRef.current;
        if (!active) {
            const start = marqueeStartRef.current;
            const page = pageRef.current;
            if (!start || start.pointerId !== event.pointerId || !page) return;
            const rect = page.getBoundingClientRect();
            const x = (event.clientX - rect.left) / (MM_TO_PX * zoom);
            const y = (event.clientY - rect.top) / (MM_TO_PX * zoom);
            setMarquee({ x: start.x, y: start.y, w: x - start.x, h: y - start.y });
            return;
        }
        if (!active || active.pointerId !== event.pointerId) return;
        const dx = (event.clientX - active.startClientX) / (MM_TO_PX * zoom);
        const dy = (event.clientY - active.startClientY) / (MM_TO_PX * zoom);
        const start = active.startElement;
        let next = { ...start };
        const guides: { x?: number; y?: number } = {};
        if (active.mode === 'move') {
            next.x += dx;
            next.y += dy;
            const moving = active.startElements;
            let moveX = dx;
            let moveY = dy;
            if (snapEnabled) {
                const left = Math.min(...moving.map((item) => item.x)) + dx;
                const top = Math.min(...moving.map((item) => item.y)) + dy;
                const right = Math.max(...moving.map((item) => item.x + item.w)) + dx;
                const bottom = Math.max(...moving.map((item) => item.y + item.h)) + dy;
                const sx = snapAxis(left, right - left, 'x', start.id, true);
                const sy = snapAxis(top, bottom - top, 'y', start.id, true);
                moveX += sx.value - left;
                moveY += sy.value - top;
                next.x = start.x + moveX;
                next.y = start.y + moveY;
                guides.x = sx.guide;
                guides.y = sy.guide;
            }
            const minX = Math.min(...moving.map((item) => item.x));
            const maxX = Math.max(...moving.map((item) => item.x + item.w));
            const minY = Math.min(...moving.map((item) => item.y));
            const maxY = Math.max(...moving.map((item) => item.y + item.h));
            moveX = Math.max(-minX, Math.min(210 - maxX, moveX));
            moveY = Math.max(-minY, Math.min(297 - maxY, moveY));
            const moved = moving.map((item) => ({
                ...item,
                x: item.x + moveX,
                y: item.y + moveY,
            }));
            const updated = { ...active, latest: next, latestElements: moved, guides };
            gestureRef.current = updated;
            setGesture(updated);
            return;
        } else {
            const handle = active.handle ?? '';
            if (handle.includes('e')) next.w = Math.max(1, start.w + dx);
            if (handle.includes('s')) next.h = Math.max(1, start.h + dy);
            if (handle.includes('w')) {
                next.x = start.x + dx;
                next.w = Math.max(1, start.w - dx);
            }
            if (handle.includes('n')) {
                next.y = start.y + dy;
                next.h = Math.max(1, start.h - dy);
            }
            if (start.type === 'image' && event.shiftKey) {
                const ratio = start.w / Math.max(start.h, 1);
                if (Math.abs(dx) >= Math.abs(dy)) next.h = next.w / ratio;
                else next.w = next.h * ratio;
            }
            if (snapEnabled) {
                if (handle.includes('w')) {
                    const right = next.x + next.w;
                    const sx = snapAxis(next.x, 0, 'x', start.id, false);
                    next.x = sx.value;
                    next.w = right - next.x;
                    guides.x = sx.guide;
                } else if (handle.includes('e')) {
                    const sx = snapAxis(next.x + next.w, 0, 'x', start.id, false);
                    next.w = sx.value - next.x;
                    guides.x = sx.guide;
                }
                if (handle.includes('n')) {
                    const bottom = next.y + next.h;
                    const sy = snapAxis(next.y, 0, 'y', start.id, false);
                    next.y = sy.value;
                    next.h = bottom - next.y;
                    guides.y = sy.guide;
                } else if (handle.includes('s')) {
                    const sy = snapAxis(next.y + next.h, 0, 'y', start.id, false);
                    next.h = sy.value - next.y;
                    guides.y = sy.guide;
                }
            }
        }
        next.w = Math.max(1, Math.min(210, next.w));
        next.h = Math.max(1, Math.min(297, next.h));
        next.x = Math.max(0, Math.min(210 - next.w, next.x));
        next.y = Math.max(0, Math.min(297 - next.h, next.y));
        next.w = Math.min(210 - next.x, next.w);
        next.h = Math.min(297 - next.y, next.h);
        const updated = { ...active, latest: next, latestElements: [next], guides };
        gestureRef.current = updated;
        setGesture(updated);
    };

    const finishGesture = (event: ReactPointerEvent<HTMLDivElement>) => {
        const active = gestureRef.current;
        if (!active) {
            const start = marqueeStartRef.current;
            const page = pageRef.current;
            if (!start || start.pointerId !== event.pointerId || !page) return;
            const rect = page.getBoundingClientRect();
            const endX = (event.clientX - rect.left) / (MM_TO_PX * zoom);
            const endY = (event.clientY - rect.top) / (MM_TO_PX * zoom);
            const left = Math.min(start.x, endX);
            const right = Math.max(start.x, endX);
            const top = Math.min(start.y, endY);
            const bottom = Math.max(start.y, endY);
            const matches = elements.filter((element) => !element.hidden
                && element.x <= right
                && element.x + element.w >= left
                && element.y <= bottom
                && element.y + element.h >= top);
            const matchIds = matches.map((element) => element.id);
            const selectedMatches = start.additive
                ? [...new Set([...selectedIds, ...matchIds])]
                : matchIds;
            setSelectedIds(selectedMatches);
            setSelectedId(selectedMatches[selectedMatches.length - 1] ?? null);
            marqueeStartRef.current = null;
            setMarquee(null);
            return;
        }
        if (active.pointerId !== event.pointerId) return;
        const next = active.latest;
        const candidates = active.mode === 'resize' ? [active.latest] : active.latestElements;
        const latestElements = candidates.map((element) => ({
            ...element,
            x: Math.round(element.x * 10) / 10,
            y: Math.round(element.y * 10) / 10,
            w: Math.round(element.w * 10) / 10,
            h: Math.round(element.h * 10) / 10,
        }));
        const valid = latestElements.every((element) =>
            element.w >= 1
            && element.h >= 1
            && element.x >= 0
            && element.y >= 0
            && element.x + element.w <= 210
            && element.y + element.h <= 297
            && (canvas !== 'inner' || isInInnerBand(element, document)));
        if (valid) {
            commit({
                ...document,
                [canvas]: { elements: elements.map((element) => latestElements.find((moved) => moved.id === element.id) ?? element) },
            });
        } else {
            setNotice('Inner-page elements must stay entirely inside the header or footer band.');
        }
        gestureRef.current = null;
        setGesture(null);
    };

    const getDropPosition = (event: DragEvent<HTMLDivElement>) => {
        const rect = pageRef.current?.getBoundingClientRect();
        if (!rect) return { x: 20, y: 35 };
        return {
            x: Math.max(0, Math.min(200, (event.clientX - rect.left) / (MM_TO_PX * zoom))),
            y: Math.max(0, Math.min(287, (event.clientY - rect.top) / (MM_TO_PX * zoom))),
        };
    };

    const dropPaletteItem = (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        const payload = event.dataTransfer.getData('application/x-eqms-canvas');
        const position = getDropPosition(event);
        if (payload.startsWith('text:')) {
            const preset = TEXT_PRESETS.find((item) => item.label === payload.slice(5));
            if (preset) addElement('text', preset.content, undefined, position);
        } else if (payload.startsWith('image:')) {
            addElement('image', undefined, payload.slice(6), position);
        } else if (payload === 'rect' || payload === 'line' || payload === 'boxes' || payload === 'image') {
            addElement(payload, undefined, payload === 'image' ? 'uum-logo' : undefined, position);
        }
    };

    const addTextAt = (event: DragEvent<HTMLButtonElement>, label: string) => {
        event.dataTransfer.setData('application/x-eqms-canvas', `text:${label}`);
        event.dataTransfer.effectAllowed = 'copy';
    };

    const setPageValue = (key: keyof CanvasDocument['page'], value: number | string) => {
        commit({ ...document, page: { ...document.page, [key]: value } });
    };

    const setQuestionSpacing = (
        key: 'spaceBeforeQuestionMm' | 'spaceBeforePartMm' | 'questionNumberGapMm',
        value: number,
    ) => {
        commit({ ...document, questions: { ...document.questions, [key]: value } });
    };

    const setQuestionNumberStyle = (value: CanvasDocument['questions']['numberStyle']) => {
        commit({ ...document, questions: { ...document.questions, numberStyle: value } });
    };

    const setPartStyle = (value: CanvasDocument['questions']['partStyle']) => {
        commit({ ...document, questions: { ...document.questions, partStyle: value } });
    };

    const setMarginValue = (key: keyof CanvasDocument['page']['margins'], value: number) => {
        const next = { ...document, page: { ...document.page, margins: { ...document.page.margins, [key]: value } } };
        if (next.inner.elements.some((element) => !isInInnerBand(element, next))) {
            setNotice('The new margins would move an inner-page element outside its header or footer band.');
            return;
        }
        commit(next);
        setNotice('');
    };

    const alignSelected = (direction: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
        if (selectedElements.length > 1) {
            const left = Math.min(...selectedElements.map((element) => element.x));
            const right = Math.max(...selectedElements.map((element) => element.x + element.w));
            const top = Math.min(...selectedElements.map((element) => element.y));
            const bottom = Math.max(...selectedElements.map((element) => element.y + element.h));
            const updated = selectedElements.map((element) => {
                let x = element.x;
                let y = element.y;
                if (direction === 'left') x = left;
                if (direction === 'center') x = (left + right - element.w) / 2;
                if (direction === 'right') x = right - element.w;
                if (direction === 'top') y = top;
                if (direction === 'middle') y = (top + bottom - element.h) / 2;
                if (direction === 'bottom') y = bottom - element.h;
                return { ...element, x, y };
            });
            applySelection(updated);
            return;
        }
        if (!selected || selected.locked) return;
        let x = selected.x;
        let y = selected.y;
        if (direction === 'left') x = 0;
        if (direction === 'center') x = (210 - selected.w) / 2;
        if (direction === 'right') x = 210 - selected.w;
        if (direction === 'top') y = 0;
        if (direction === 'bottom') y = 297 - selected.h;
        if (direction === 'middle') y = (297 - selected.h) / 2;
        if (canvas === 'inner') {
            const headerEnd = document.page.margins.top * 10;
            const footerStart = 297 - document.page.margins.bottom * 10;
            const inFooter = selected.y >= footerStart;
            const bandStart = inFooter ? footerStart : 0;
            const bandEnd = inFooter ? 297 : headerEnd;
            if (direction === 'top') y = bandStart;
            if (direction === 'middle') y = bandStart + (bandEnd - bandStart - selected.h) / 2;
            if (direction === 'bottom') y = bandEnd - selected.h;
        }
        mutateSelected({ x, y });
    };

    const applySelection = (updated: CanvasElement[]) => {
        if (updated.some((element) => element.locked)) {
            setNotice('Unlock selected elements before changing their positions.');
            return;
        }
        if (updated.some((element) => element.x < 0 || element.y < 0 || element.x + element.w > 210 || element.y + element.h > 297
            || (canvas === 'inner' && !isInInnerBand(element, document)))) {
            setNotice('The selection must remain within the page and its header or footer bands.');
            return;
        }
        const byId = new Map(updated.map((element) => [element.id, element]));
        commit({ ...document, [canvas]: { elements: elements.map((element) => byId.get(element.id) ?? element) } });
        setNotice('');
    };

    const distributeSelected = (axis: 'x' | 'y') => {
        if (selectedElements.length < 3) return;
        const sorted = [...selectedElements].sort((a, b) => axis === 'x' ? a.x - b.x : a.y - b.y);
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const start = axis === 'x' ? first.x : first.y;
        const end = axis === 'x' ? last.x + last.w : last.y + last.h;
        const totalSize = sorted.reduce((sum, element) => sum + (axis === 'x' ? element.w : element.h), 0);
        const gap = (end - start - totalSize) / (sorted.length - 1);
        let cursor = start;
        const updated = sorted.map((element) => {
            const position = cursor;
            cursor += (axis === 'x' ? element.w : element.h) + gap;
            return axis === 'x' ? { ...element, x: position } : { ...element, y: position };
        });
        applySelection(updated);
    };

    const nudgeSelected = (dx: number, dy: number) => {
        if (!selected || selected.locked) return;
        if (editingSelectedGroup) {
            const next = {
                ...selected,
                x: Math.max(0, Math.min(210 - selected.w, selected.x + dx)),
                y: Math.max(0, Math.min(297 - selected.h, selected.y + dy)),
            };
            applySelection([next]);
            return;
        }
        if (selectedElements.length > 1 || selected.groupId) {
            const groupIds = new Set(selectedElements.map((element) => element.groupId).filter((id): id is string => Boolean(id)));
            const moving = elements.filter((element) => selectedIds.includes(element.id)
                || Boolean(selected.groupId && element.groupId === selected.groupId)
                || Boolean(element.groupId && groupIds.has(element.groupId)));
            if (moving.some((element) => element.locked)) {
                setNotice('Unlock selected elements before moving them.');
                return;
            }
            const minX = Math.min(...moving.map((element) => element.x));
            const maxX = Math.max(...moving.map((element) => element.x + element.w));
            const minY = Math.min(...moving.map((element) => element.y));
            const maxY = Math.max(...moving.map((element) => element.y + element.h));
            const moveX = Math.max(-minX, Math.min(210 - maxX, dx));
            const moveY = Math.max(-minY, Math.min(297 - maxY, dy));
            applySelection(moving.map((element) => ({ ...element, x: element.x + moveX, y: element.y + moveY })));
            return;
        }
        const next = {
            ...selected,
            x: Math.max(0, Math.min(210 - selected.w, selected.x + dx)),
            y: Math.max(0, Math.min(297 - selected.h, selected.y + dy)),
        };
        if (canvas === 'inner' && !isInInnerBand(next, document)) {
            setNotice('Inner-page elements must stay entirely inside the header or footer band.');
            return;
        }
        mutateSelected({ x: Math.round(next.x * 10) / 10, y: Math.round(next.y * 10) / 10 });
    };

    useEffect(() => {
        const keydown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            const editing = target && (target.matches('input, textarea, select') || target.isContentEditable);
            if (event.key === 'Escape' && toolbarPopover) {
                event.preventDefault();
                setToolbarPopover(null);
                return;
            }
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !editing) {
                event.preventDefault();
                dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
                return;
            }
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y' && !editing) {
                event.preventDefault();
                dispatch({ type: 'redo' });
                return;
            }
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd' && !editing) {
                event.preventDefault();
                duplicateSelected();
                return;
            }
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c' && !editing) {
                event.preventDefault();
                copySelection();
                return;
            }
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v' && !editing) {
                event.preventDefault();
                pasteSelection();
                return;
            }
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'g' && !editing) {
                event.preventDefault();
                toggleGroup();
                return;
            }
            if (editing) return;
            if (event.key === 'Delete' || event.key === 'Backspace') {
                event.preventDefault();
                deleteSelected();
            } else if (event.key.startsWith('Arrow')) {
                event.preventDefault();
                const step = event.shiftKey ? 5 : 1;
                nudgeSelected(
                    event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0,
                    event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0,
                );
            } else if (event.key === 'Escape') {
                selectElement(null);
                setEditingId(null);
                setShowShortcuts(false);
            }
        };
        window.addEventListener('keydown', keydown);
        return () => window.removeEventListener('keydown', keydown);
    });

    const startTextEdit = (element: CanvasElement) => {
        if (element.type !== 'text' || element.locked) return;
        setEditingId(element.id);
        setEditText(element.content ?? '');
    };

    const finishTextEdit = (save: boolean) => {
        if (save && editingId) {
            commit({
                ...document,
                [canvas]: {
                    elements: elements.map((element) => element.id === editingId ? { ...element, content: editText } : element),
                },
            });
        }
        setEditingId(null);
    };

    const pageStart = canvas === 'cover' ? document.cover.elements : document.inner.elements;
    const previewQuestionLabel = document.questions.numberStyle === 'paren' ? '(1)' : '1.';
    const previewPartLabel = document.questions.partStyle === 'wrapped' ? '(a)' : 'a)';
    const setManualZoom = (value: number) => {
        zoomModeRef.current = 'manual';
        setZoom(value);
    };
    const fitToWidth = () => {
        zoomModeRef.current = 'fit';
        setZoom(getFitZoom());
    };
    const toggleFullscreen = async () => {
        const editor = editorRef.current;
        if (!editor) return;
        setNotice('');
        try {
            if (window.document.fullscreenElement === editor) {
                await window.document.exitFullscreen();
                return;
            }
            if (!window.document.fullscreenEnabled || typeof editor.requestFullscreen !== 'function') {
                setNotice('Fullscreen is not supported or is blocked by this browser.');
                return;
            }
            await editor.requestFullscreen();
        } catch (error) {
            if (error instanceof DOMException) {
                setNotice('The browser blocked fullscreen mode. Check its permissions and try again.');
                return;
            }
            throw error;
        }
    };

    const applyToolbarChange = (changes: Partial<CanvasElement>) => {
        if (!editingId) {
            mutateSelected(changes);
            return;
        }
        const targets = selectedElements.filter((element) => !element.locked);
        const updated = targets.map((element) => ({
            ...element,
            ...changes,
            ...(element.id === editingId ? { content: editText } : {}),
        }));
        if (updated.some((element) => element.x < 0 || element.y < 0 || element.w < 1 || element.h < 1 || element.x + element.w > 210 || element.y + element.h > 297)) {
            setNotice('Element dimensions must remain within the A4 page.');
            return;
        }
        if (canvas === 'inner' && updated.some((element) => !isInInnerBand(element, document))) {
            setNotice('Inner-page elements must stay entirely inside the header or footer band.');
            return;
        }
        const changesById = new Map(updated.map((element) => [element.id, element]));
        commit({ ...document, [canvas]: { elements: elements.map((element) => changesById.get(element.id) ?? element) } });
        setNotice('');
    };
    useEffect(() => {
        if (selected?.type === 'text') setColorDraft(selected.color ?? '#000000');
    }, [selectedId, selected?.color, selected?.type]);
    const updateTextColor = (value: string) => {
        setColorDraft(value);
        if (/^#[0-9a-fA-F]{6}$/.test(value)) applyToolbarChange({ color: value });
    };
    const insertPlaceholder = (field: string) => {
        const value = `{${field}}`;
        if (editingId && textEditorRef.current) {
            const input = textEditorRef.current;
            const start = input.selectionStart;
            const end = input.selectionEnd;
            const nextText = `${editText.slice(0, start)}${value}${editText.slice(end)}`.slice(0, 600);
            setEditText(nextText);
            requestAnimationFrame(() => {
                input.focus();
                input.setSelectionRange(start + value.length, start + value.length);
            });
        } else if (selected?.type === 'text') {
            applyToolbarChange({ content: `${selected.content ?? ''}${value}`.slice(0, 600) });
        }
        setToolbarPopover(null);
    };
    const setLineOrientation = (orientation: 'horizontal' | 'vertical') => {
        if (selected?.type !== 'line') return;
        const bandLimit = canvas === 'inner'
            ? selected.y >= 297 - document.page.margins.bottom * 10
                ? 297
                : document.page.margins.top * 10
            : 297;
        const availableHeight = Math.max(1, bandLimit - selected.y);
        applyToolbarChange(orientation === 'vertical'
            ? { orientation, w: 1, h: Math.min(Math.max(selected.w, selected.h), availableHeight) }
            : { orientation, w: Math.max(selected.w, selected.h), h: 1 });
    };
    const popoverButton = (key: string, label: string, icon: string, content: React.ReactNode, compact = false) => (
        <div className={classNames('relative shrink-0', compact && 'hidden xl:block')}>
            <EditorIconButton
                icon={icon}
                label={label}
                title={label}
                pressed={toolbarPopover === key}
                disabled={Boolean(effectiveElement?.locked)}
                onClick={() => setToolbarPopover(toolbarPopover === key ? null : key)}
            />
            {toolbarPopover === key && (
                <div className="absolute left-0 top-10 z-50 w-64 rounded-xl border border-border bg-surface p-3 shadow-[var(--surface-shadow)]" role="dialog" aria-label={label}>
                    {content}
                </div>
            )}
        </div>
    );
    const popoverField = (label: string, value: number, min: number, max: number, step: number, onChange: (value: number) => void) => (
        <label className="flex items-center justify-between gap-3 text-xs font-medium text-muted-text">
            {label}
            <Input type="number" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))}
                className="h-8 w-24 px-2" />
        </label>
    );

    return (
        <div
            ref={editorRef}
            className={classNames('min-w-0', isFullscreen && 'flex h-dvh flex-col overflow-hidden bg-background')}
        >
            <header className="sticky top-0 z-40 -mx-4 flex h-12 items-center gap-2 border-b border-border bg-surface/95 px-3 shadow-[var(--surface-shadow)] backdrop-blur sm:-mx-6 sm:px-4 lg:-mx-8 lg:px-6">
                <EditorIconButton icon="back" label="Back to templates" title="Back to templates" onClick={onBack} />
                <input
                    aria-label="Template name"
                    value={templateName}
                    onChange={(event) => onTemplateNameChange(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') event.preventDefault();
                    }}
                    maxLength={255}
                    required
                    className="h-8 min-w-0 max-w-56 flex-1 rounded-md border border-border bg-background px-2 text-sm font-semibold text-ink hover:border-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary"
                    style={{ color: 'var(--ink)' }}
                />
                <span className={classNames('hidden rounded-full px-2 py-1 text-[10px] font-semibold sm:inline-flex', hasUnsavedChanges ? 'bg-warning-bg text-warning' : 'bg-success-bg text-success')}>
                    {hasUnsavedChanges ? 'Unsaved' : 'Saved'}
                </span>
                {versionStatus && <span className="hidden rounded-full bg-background px-2 py-1 text-[10px] font-medium text-muted-text lg:inline-flex" style={{ color: 'var(--muted-text)' }}>{versionStatus}</span>}
                <div className="flex items-center pl-1">
                    <EditorIconButton icon="undo" label="Undo" title="Undo (Ctrl/Cmd+Z)" onClick={() => dispatch({ type: 'undo' })} disabled={history.past.length === 0} />
                    <EditorIconButton icon="redo" label="Redo" title="Redo (Ctrl/Cmd+Y)" onClick={() => dispatch({ type: 'redo' })} disabled={history.future.length === 0} />
                </div>
                <div className="min-w-0 flex-1" />
                <EditorIconButton icon="more" label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => setShowShortcuts(true)} />
                <EditorIconButton
                    icon={isFullscreen ? 'collapse' : 'expand'}
                    label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                    onClick={() => void toggleFullscreen()}
                />
                <Button type="button" variant="outline" size="sm" className="h-8 px-2 text-xs sm:px-3 sm:text-sm" onClick={onPreview} disabled={!csrfToken || previewing}>
                    {previewing ? 'Preparing…' : 'Preview PDF'}
                </Button>
                {onSaveAndActivate && <Button type="button" variant="outline" size="sm" className="h-8 px-2 text-xs sm:px-3 sm:text-sm" onClick={onSaveAndActivate} disabled={saving}>Save &amp; activate</Button>}
                <Button type="button" size="sm" className="h-8 px-2 text-xs sm:px-3 sm:text-sm" onClick={onSave} disabled={saving}>
                    {saving ? 'Saving…' : saveLabel}
                </Button>
            </header>

            <div ref={toolbarRef} className="relative z-30 flex h-11 flex-nowrap items-center gap-1 overflow-visible border-b border-border bg-surface px-2" aria-label="Contextual toolbar">
                {!selected ? (
                    <>
                        <div className="relative">
                            <Button type="button" variant="ghost" size="sm" className="h-8 gap-2 px-2" aria-label="Page Setting" onClick={() => setToolbarPopover(toolbarPopover === 'page' ? null : 'page')}>
                                <EditorIcon name="settings" /> Page Setting
                            </Button>
                            {toolbarPopover === 'page' && (
                                <div className="absolute left-0 top-10 z-50 max-h-[75vh] w-[320px] overflow-y-auto rounded-xl border border-border bg-surface p-4 shadow-[var(--surface-shadow)]" role="dialog" aria-label="Page settings">
                                    <h2 className="mb-3 text-sm font-semibold text-ink">Page settings</h2>
                                    <div className="space-y-2">
                                        {(['top', 'bottom', 'left', 'right'] as const).map((margin) => (
                                            <label key={margin} className="flex items-center justify-between gap-3 text-xs capitalize text-muted-text">{margin} margin (cm)
                                                <Input type="number" min={1} max={5} step={0.1} value={document.page.margins[margin]} onChange={(event) => setMarginValue(margin, Number(event.target.value))} className="h-8 w-24 px-2" />
                                            </label>
                                        ))}
                                        <label className="flex items-center justify-between gap-3 text-xs text-muted-text">Default font
                                            <select value={document.page.font} onChange={(event) => setPageValue('font', event.target.value)} className="h-8 rounded-md border border-border bg-surface px-2 text-xs">
                                                {(['helvetica', 'computer-modern', 'times', 'palatino', 'courier', 'lmodern'] as const).map((font) => <option key={font} value={font}>{font}</option>)}
                                            </select>
                                        </label>
                                        <label className="flex items-center justify-between gap-3 text-xs text-muted-text">Size
                                            <select value={document.page.fontSize} onChange={(event) => setPageValue('fontSize', Number(event.target.value))} className="h-8 rounded-md border border-border bg-surface px-2 text-xs">
                                                {[10, 11, 12].map((size) => <option key={size} value={size}>{size} pt</option>)}
                                            </select>
                                        </label>
                                        <label className="flex items-center justify-between gap-3 text-xs text-muted-text">Line spacing
                                            <select value={document.page.lineSpacing} onChange={(event) => setPageValue('lineSpacing', Number(event.target.value))} className="h-8 rounded-md border border-border bg-surface px-2 text-xs">
                                                {[1, 1.1, 1.2, 1.5].map((spacing) => <option key={spacing} value={spacing}>{spacing}</option>)}
                                            </select>
                                        </label>
                                        <label className="flex items-center justify-between gap-3 text-xs text-muted-text">Answer space per mark (cm)
                                            <Input type="number" min={0} max={5} step={0.1} value={document.page.answerSpacePerMark} onChange={(event) => setPageValue('answerSpacePerMark', Number(event.target.value))} className="h-8 w-24 px-2" />
                                        </label>
                                    </div>
                                    <div className="my-3 border-t border-border pt-3">
                                        <h3 className="mb-2 text-xs font-semibold text-ink">Question layout</h3>
                                        <div className="space-y-2">
                                            <label className="flex items-center justify-between gap-3 text-xs text-muted-text">Space before question (mm)
                                                <Input type="number" min={0} max={30} step={0.5} value={document.questions.spaceBeforeQuestionMm} onChange={(event) => setQuestionSpacing('spaceBeforeQuestionMm', Number(event.target.value))} className="h-8 w-24 px-2" />
                                            </label>
                                            <label className="flex items-center justify-between gap-3 text-xs text-muted-text">Space before sub-question (mm)
                                                <Input type="number" min={0} max={30} step={0.5} value={document.questions.spaceBeforePartMm} onChange={(event) => setQuestionSpacing('spaceBeforePartMm', Number(event.target.value))} className="h-8 w-24 px-2" />
                                            </label>
                                            <label className="flex items-center justify-between gap-3 text-xs text-muted-text">Gap after number (mm)
                                                <Input type="number" min={0} max={10} step={0.5} value={document.questions.questionNumberGapMm} onChange={(event) => setQuestionSpacing('questionNumberGapMm', Number(event.target.value))} className="h-8 w-24 px-2" />
                                            </label>
                                            <label className="flex items-center justify-between gap-3 text-xs text-muted-text">Question number style
                                                <select value={document.questions.numberStyle} onChange={(event) => setQuestionNumberStyle(event.target.value === 'paren' ? 'paren' : 'dot')} className="h-8 rounded-md border border-border bg-surface px-2 text-xs">
                                                    <option value="dot">1.</option>
                                                    <option value="paren">(1)</option>
                                                </select>
                                            </label>
                                            <label className="flex items-center justify-between gap-3 text-xs text-muted-text">Sub-question style
                                                <select value={document.questions.partStyle} onChange={(event) => setPartStyle(event.target.value === 'wrapped' ? 'wrapped' : 'paren')} className="h-8 rounded-md border border-border bg-surface px-2 text-xs">
                                                    <option value="paren">a)</option>
                                                    <option value="wrapped">(a)</option>
                                                </select>
                                            </label>
                                        </div>
                                    </div>
                                    <div className="my-3 border-t border-border pt-3">
                                        <h3 className="mb-2 text-xs font-semibold text-ink">Template details</h3>
                                        {editableTemplateCode && <label className="mb-2 block text-xs text-muted-text">Template code
                                            <Input value={templateCode} onChange={(event) => onTemplateCodeChange(event.target.value)} maxLength={50} required className="mt-1 h-8" />
                                        </label>}
                                        <label className="block text-xs text-muted-text">Description
                                            <Input value={templateDescription} onChange={(event) => onTemplateDescriptionChange(event.target.value)} maxLength={10000} className="mt-1 h-8" />
                                        </label>
                                    </div>
                                </div>
                            )}
                        </div>
                        <span className="truncate text-xs text-muted-text">Click an element, or drag to select several</span>
                    </>
                ) : selectedIds.length > 1 ? (
                    <>
                        {selected?.type === 'text' && selectedElements.every((element) => element.type === 'text') && (
                            <>
                                <select aria-label="Font family" value={selected.font} onChange={(event) => applyToolbarChange({ font: event.target.value })} className="h-8 max-w-36 rounded-md border border-border bg-surface px-2 text-xs">
                                    {(['times', 'helvetica', 'palatino', 'courier', 'lmodern'] as const).map((font) => <option key={font} value={font} style={{ fontFamily: font }}>{font}</option>)}
                                </select>
                                <div className="flex h-8 items-center rounded-md border border-border">
                                    <button type="button" aria-label="Decrease font size" title="Decrease font size" onClick={() => applyToolbarChange({ size: Math.max(6, (selected.size ?? 12) - 1) })} className="size-7 text-ink hover:bg-background">−</button>
                                    <input aria-label="Font size" type="number" min={6} max={72} value={selected.size ?? 12} onChange={(event) => applyToolbarChange({ size: Math.max(6, Math.min(72, Number(event.target.value) || 6)) })} className="h-7 w-10 border-x border-border text-center text-xs outline-none" />
                                    <button type="button" aria-label="Increase font size" title="Increase font size" onClick={() => applyToolbarChange({ size: Math.min(72, (selected.size ?? 12) + 1) })} className="size-7 text-ink hover:bg-background">+</button>
                                </div>
                                <div className="flex items-center gap-1">
                                    <EditorIconButton icon="bold" label="Bold" title="Bold" pressed={Boolean(selected.bold)} onClick={() => applyToolbarChange({ bold: !selected.bold })} />
                                    <EditorIconButton icon="italic" label="Italic" title="Italic" pressed={Boolean(selected.italic)} onClick={() => applyToolbarChange({ italic: !selected.italic })} />
                                    <EditorIconButton icon="underline" label="Underline" title="Underline" pressed={Boolean(selected.underline)} onClick={() => applyToolbarChange({ underline: !selected.underline })} />
                                </div>
                                {popoverButton('text-color', 'Text colour', 'shape', <div className="grid grid-cols-6 gap-2">{['#000000', '#334155', '#64748b', '#dc2626', '#ea580c', '#d97706', '#16a34a', '#0891b2', '#2563eb', '#4f46e5', '#9333ea', '#ffffff'].map((color) => <button key={color} type="button" aria-label={color} title={color} onClick={() => updateTextColor(color)} className="size-7 rounded border border-border" style={{ backgroundColor: color }} />)}</div>, true)}
                                {popoverButton('text-more', 'More text options', 'more', <div className="space-y-2"><select aria-label="Vertical alignment" value={selected.valign} onChange={(event) => applyToolbarChange({ valign: event.target.value as CanvasElement['valign'] })} className="h-8 w-full rounded border border-border px-2">{(['top', 'middle', 'bottom'] as const).map((value) => <option key={value} value={value}>{value}</option>)}</select><Input aria-label="Line spacing" type="number" min={1} max={120} step={0.5} value={selected.lineHeight} onChange={(event) => applyToolbarChange({ lineHeight: Number(event.target.value) })} className="h-8" /></div>, true)}
                            </>
                        )}
                        <div className="flex items-center border-l border-border pl-1">
                            {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((direction) => (
                                <EditorIconButton key={direction} icon={direction === 'center' || direction === 'middle' ? 'center' : direction === 'left' || direction === 'right' ? direction : 'align'} label={`Align ${direction} to selection`} title={selectedElements.some((element) => element.locked) ? 'Unlock selected elements to align' : `Align ${direction} to selection`} disabled={selectedElements.some((element) => element.locked)} onClick={() => alignSelected(direction)} />
                            ))}
                        </div>
                        <EditorIconButton icon="distribute" label="Distribute horizontally" title={selectedIds.length < 3 ? 'Select at least 3 elements to distribute' : 'Distribute horizontally'} disabled={selectedIds.length < 3 || selectedElements.some((element) => element.locked)} onClick={() => distributeSelected('x')} />
                        <EditorIconButton icon="distribute" label="Distribute vertically" title={selectedIds.length < 3 ? 'Select at least 3 elements to distribute' : 'Distribute vertically'} disabled={selectedIds.length < 3 || selectedElements.some((element) => element.locked)} onClick={() => distributeSelected('y')} />
                        <EditorIconButton icon="block" label={selected?.groupId ? 'Ungroup selection' : 'Group selection'} title={selected?.groupId ? 'Ungroup selection' : 'Group selection (Ctrl/Cmd+G)'} onClick={toggleGroup} />
                        {popoverButton('layers', 'Layer order', 'layers', <div className="grid grid-cols-2 gap-2">
                            {([['front', 'To front'], ['forward', 'Forward'], ['backward', 'Backward'], ['back', 'To back']] as const).map(([direction, label]) => <Button key={direction} type="button" size="sm" variant="outline" onClick={() => { reorderSelection(direction); setToolbarPopover(null); }}>{label}</Button>)}
                        </div>, true)}
                        <EditorIconButton icon="lock" label="Toggle lock" title="Lock or unlock selection (Ctrl+Alt+L)" onClick={toggleSelectedLock} />
                    </>
                ) : selected?.type === 'text' ? (
                    <>
                        <label className="sr-only" htmlFor="toolbar-font">Font family</label>
                        <select id="toolbar-font" aria-label="Font family" value={selected.font} disabled={selected.locked} onChange={(event) => applyToolbarChange({ font: event.target.value as CanvasElement['font'] })} className="h-8 max-w-36 rounded-md border border-border bg-surface px-2 text-xs disabled:opacity-40">
                            {(['times', 'helvetica', 'palatino', 'courier', 'lmodern'] as const).map((font) => <option key={font} value={font} style={{ fontFamily: font }}>{font}</option>)}
                        </select>
                        <div className="flex h-8 items-center rounded-md border border-border">
                            <button type="button" aria-label="Decrease font size" title="Decrease font size" disabled={selected.locked} onClick={() => applyToolbarChange({ size: Math.max(6, (selected.size ?? 12) - 1), lineHeight: Math.max(1, (selected.size ?? 12) - 1) * 1.2 })} className="size-7 text-ink hover:bg-background disabled:opacity-40">−</button>
                            <input aria-label="Font size" type="number" min={6} max={72} disabled={selected.locked} value={selected.size ?? 12} onChange={(event) => {
                                const size = Math.max(6, Math.min(72, Number(event.target.value) || 6));
                                applyToolbarChange({ size, lineHeight: size * 1.2 });
                            }} className="h-7 w-10 border-x border-border text-center text-xs outline-none" />
                            <button type="button" aria-label="Increase font size" title="Increase font size" disabled={selected.locked} onClick={() => applyToolbarChange({ size: Math.min(72, (selected.size ?? 12) + 1), lineHeight: Math.min(72, (selected.size ?? 12) + 1) * 1.2 })} className="size-7 text-ink hover:bg-background disabled:opacity-40">+</button>
                        </div>
                        {popoverButton('font-size-presets', 'Font size presets', 'text', <div className="grid grid-cols-4 gap-1">{[6, 8, 9, 10, 11, 12, 14, 16, 18, 24, 32, 48, 72].map((size) => <button key={size} type="button" onClick={() => applyToolbarChange({ size, lineHeight: size * 1.2 })} className={classNames('rounded px-2 py-1.5 text-xs hover:bg-primary-tint', selected.size === size && 'bg-primary-tint font-semibold text-primary')}>{size}</button>)}</div>, true)}
                        <div className="flex items-center border-l border-border pl-1">
                            {(['bold', 'italic', 'underline'] as const).map((style) => <EditorIconButton key={style} icon={style} label={style[0].toUpperCase() + style.slice(1)} pressed={Boolean(selected[style])} disabled={selected.locked} onClick={() => applyToolbarChange({ [style]: !selected[style] })} />)}
                        </div>
                        {popoverButton('text-color', 'Text colour', 'shape', <div className="space-y-2">
                            <div className="grid grid-cols-6 gap-2">{['#000000', '#334155', '#64748b', '#dc2626', '#ea580c', '#d97706', '#16a34a', '#0891b2', '#2563eb', '#4f46e5', '#9333ea', '#ffffff'].map((color) => <button key={color} type="button" aria-label={color} title={color} onClick={() => updateTextColor(color)} className="size-7 rounded border border-border" style={{ backgroundColor: color }} />)}</div>
                            <label className="flex items-center gap-2 text-xs text-muted-text">Hex <input type="text" value={colorDraft} maxLength={7} onChange={(event) => updateTextColor(event.target.value)} className="h-8 min-w-0 flex-1 rounded border border-border px-2 font-mono" /></label>
                        </div>, true)}
                        <div className="flex items-center border-l border-border pl-1">
                            {(['left', 'center', 'right', 'justify'] as const).map((align) => <EditorIconButton key={align} icon={align} label={`Align ${align}`} pressed={selected.align === align} disabled={selected.locked} onClick={() => applyToolbarChange({ align })} />)}
                        </div>
                        {popoverButton('text-more', 'More text options', 'more', <div className="space-y-3">
                            <label className="block text-xs text-muted-text">Vertical align
                                <select value={selected.valign} onChange={(event) => applyToolbarChange({ valign: event.target.value as CanvasElement['valign'] })} className="mt-1 h-8 w-full rounded border border-border px-2">
                                    {(['top', 'middle', 'bottom'] as const).map((value) => <option key={value} value={value}>{value}</option>)}
                                </select>
                            </label>
                            <label className="block text-xs text-muted-text">Line spacing (pt)
                                <Input type="number" min={1} max={120} step={0.5} value={selected.lineHeight} onChange={(event) => applyToolbarChange({ lineHeight: Number(event.target.value) })} className="mt-1 h-8" />
                            </label>
                            <select aria-label="Line spacing preset" onChange={(event) => applyToolbarChange({ lineHeight: (selected.size ?? 12) * Number(event.target.value) })} defaultValue="" className="h-8 w-full rounded border border-border px-2 text-xs">
                                <option value="" disabled>Line spacing preset</option><option value="1">Single</option><option value="1.2">1.2×</option><option value="1.5">1.5×</option>
                            </select>
                            <div><p className="mb-1 text-xs font-medium text-muted-text">Insert field</p><div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">{PLACEHOLDERS.map((field) => <button key={field} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertPlaceholder(field)} className="rounded bg-background px-2 py-1 text-[10px]">{`{${field}}`}</button>)}</div></div>
                        </div>, true)}
                        {popoverButton('position', 'Position', 'position', <div className="grid grid-cols-2 gap-2">
                            {(['x', 'y', 'w', 'h'] as const).map((key) => <label key={key} className="text-xs text-muted-text">{key.toUpperCase()} (mm)<Input type="number" step={0.1} min={key === 'w' || key === 'h' ? 1 : 0} max={key === 'x' || key === 'w' ? 210 : 297} value={selected[key]} onChange={(event) => applyToolbarChange({ [key]: Math.round(Number(event.target.value) * 10) / 10 })} className="mt-1 h-8 px-2" /></label>)}
                        </div>, true)}
                        {popoverButton('layers', 'Layer order', 'layers', <div className="grid grid-cols-2 gap-2">
                            {([['front', 'To front'], ['forward', 'Forward'], ['backward', 'Backward'], ['back', 'To back']] as const).map(([direction, label]) => <Button key={direction} type="button" size="sm" variant="outline" onClick={() => { reorderSelection(direction); setToolbarPopover(null); }}>{label}</Button>)}
                        </div>, true)}
                        <EditorIconButton icon={selected.locked ? 'unlock' : 'lock'} label={selected.locked ? 'Unlock element' : 'Lock element'} title={selected.locked ? 'Unlock (Ctrl+Alt+L)' : 'Lock (Ctrl+Alt+L)'} onClick={toggleSelectedLock} />
                    </>
                ) : selected?.type === 'image' ? (
                    <>
                        <label className="relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink hover:bg-background" title="Replace image">
                            <EditorIcon name="replace" /><span className="sr-only">Replace image</span>
                            <input type="file" accept="image/png,image/jpeg" className="absolute inset-0 cursor-pointer opacity-0" disabled={selected.locked || imageBusy} onChange={(event) => {
                                const file = event.target.files?.[0];
                                if (file) void addUploadedImage(file, selected.id);
                                event.currentTarget.value = '';
                            }} />
                        </label>
                        {popoverButton('position', 'Position', 'position', <div className="grid grid-cols-2 gap-2">{(['x', 'y', 'w', 'h'] as const).map((key) => <label key={key} className="text-xs text-muted-text">{key.toUpperCase()} (mm)<Input type="number" step={0.1} min={key === 'w' || key === 'h' ? 1 : 0} max={key === 'x' || key === 'w' ? 210 : 297} value={selected[key]} onChange={(event) => applyToolbarChange({ [key]: Math.round(Number(event.target.value) * 10) / 10 })} className="mt-1 h-8 px-2" /></label>)}</div>, true)}
                        {popoverButton('layers', 'Layer order', 'layers', <div className="grid grid-cols-2 gap-2">{([['front', 'To front'], ['forward', 'Forward'], ['backward', 'Backward'], ['back', 'To back']] as const).map(([direction, label]) => <Button key={direction} type="button" size="sm" variant="outline" onClick={() => { reorderSelection(direction); setToolbarPopover(null); }}>{label}</Button>)}</div>, true)}
                        <EditorIconButton icon={selected.locked ? 'unlock' : 'lock'} label={selected.locked ? 'Unlock element' : 'Lock element'} onClick={toggleSelectedLock} />
                    </>
                ) : selected && ['rect', 'line', 'boxes'].includes(selected.type) ? (
                    <>
                        {(selected.type === 'rect' || selected.type === 'line') && popoverButton('stroke-color', 'Stroke colour', 'shape', <label className="block text-xs text-muted-text">Stroke colour<Input type="color" value={selected.strokeColor} onChange={(event) => applyToolbarChange({ strokeColor: event.target.value })} className="mt-1 h-8 w-full p-1" /></label>, true)}
                        {selected.type === 'rect' && popoverButton('fill-color', 'Fill colour', 'shape', <div className="space-y-2"><label className="block text-xs text-muted-text">Fill colour<Input type="color" value={selected.fill ?? '#ffffff'} onChange={(event) => applyToolbarChange({ fill: event.target.value })} className="mt-1 h-8 w-full p-1" /></label><Button type="button" variant="outline" size="sm" onClick={() => applyToolbarChange({ fill: null })}>No fill</Button></div>, true)}
                        {popoverButton('shape-style', selected.type === 'boxes' ? 'Writing box settings' : 'Stroke width', 'shape', <div className="space-y-2">
                            {selected.type === 'boxes' && <>
                                {popoverField('Count', selected.count ?? 1, 1, 20, 1, (value) => applyToolbarChange({ count: value, w: value * (selected.cellW ?? 1) }))}
                                {popoverField('Cell width (mm)', selected.cellW ?? 1, 1, 100, 0.1, (value) => applyToolbarChange({ cellW: value, w: (selected.count ?? 1) * value }))}
                                {popoverField('Cell height (mm)', selected.cellH ?? 1, 1, 100, 0.1, (value) => applyToolbarChange({ cellH: value, h: value }))}
                            </>}
                            {popoverField('Stroke width (pt)', selected.strokeWidth ?? 0.5, 0, 5, 0.1, (value) => applyToolbarChange({ strokeWidth: value }))}
                            {selected.type === 'line' && <label className="flex items-center justify-between text-xs text-muted-text">Orientation
                                <select value={selected.orientation} onChange={(event) => setLineOrientation(event.target.value as 'horizontal' | 'vertical')} className="h-8 rounded border border-border px-2"><option value="horizontal">Horizontal</option><option value="vertical">Vertical</option></select>
                            </label>}
                        </div>, true)}
                        {popoverButton('position', 'Position', 'position', <div className="grid grid-cols-2 gap-2">{(['x', 'y', 'w', 'h'] as const).map((key) => <label key={key} className="text-xs text-muted-text">{key.toUpperCase()} (mm)<Input type="number" step={0.1} min={key === 'w' || key === 'h' ? 1 : 0} max={key === 'x' || key === 'w' ? 210 : 297} value={selected[key]} onChange={(event) => applyToolbarChange({ [key]: Math.round(Number(event.target.value) * 10) / 10 })} className="mt-1 h-8 px-2" /></label>)}</div>, true)}
                        {popoverButton('layers', 'Layer order', 'layers', <div className="grid grid-cols-2 gap-2">{([['front', 'To front'], ['forward', 'Forward'], ['backward', 'Backward'], ['back', 'To back']] as const).map(([direction, label]) => <Button key={direction} type="button" size="sm" variant="outline" onClick={() => { reorderSelection(direction); setToolbarPopover(null); }}>{label}</Button>)}</div>, true)}
                        <EditorIconButton icon={selected.locked ? 'unlock' : 'lock'} label={selected.locked ? 'Unlock element' : 'Lock element'} onClick={toggleSelectedLock} />
                    </>
                ) : null}
                {selected && <div className="relative ml-auto">
                    {selected.groupId && (
                        <EditorIconButton
                            icon="position"
                            label="Move one group item"
                            title={editingSelectedGroup ? 'Move whole group; click to edit one item' : 'Edit one item without ungrouping'}
                            pressed={editingSelectedGroup}
                            onClick={() => setEditingGroupId(editingSelectedGroup ? null : selected.groupId ?? null)}
                        />
                    )}
                    <EditorIconButton icon="more" label="More editing controls" title="More editing controls" pressed={toolbarPopover === 'compact-more'} onClick={() => setToolbarPopover(toolbarPopover === 'compact-more' ? null : 'compact-more')} />
                    {toolbarPopover === 'compact-more' && <div className="absolute right-0 top-10 z-50 flex max-h-[70vh] w-72 flex-wrap gap-1 overflow-y-auto rounded-xl border border-border bg-surface p-2 shadow-[var(--surface-shadow)]">
                        <div className="flex w-full flex-wrap gap-1">
                            <Button type="button" size="sm" variant="outline" title={selected.locked ? 'Unlock the selection to duplicate' : 'Duplicate'} onClick={duplicateSelected} disabled={selected.locked}>Duplicate</Button>
                            <Button type="button" size="sm" variant="outline" onClick={copySelection}>Copy</Button>
                            <Button type="button" size="sm" variant="outline" onClick={pasteSelection}>Paste</Button>
                            <Button type="button" size="sm" variant="outline" title={selectedElements.every((element) => element.locked) ? 'Unlock an element to delete it' : 'Delete'} onClick={deleteSelected} disabled={selectedElements.every((element) => element.locked)}>Delete</Button>
                        </div>
                        <div className="flex w-full flex-wrap gap-1 border-t border-border pt-1">
                            {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((direction) => <Button key={direction} type="button" size="sm" variant="outline" title={selectedElements.some((element) => element.locked) ? 'Unlock selected elements to align' : `Align ${direction}`} disabled={selectedElements.some((element) => element.locked)} onClick={() => alignSelected(direction)}>Align {direction}</Button>)}
                            {selectedIds.length > 1 && <Button type="button" size="sm" variant="outline" onClick={toggleGroup}>{selected?.groupId ? 'Ungroup' : 'Group'}</Button>}
                        </div>
                        {selected.type === 'text' && <>
                            {popoverButton('font-size-presets', 'Font size presets', 'text', <div className="grid grid-cols-4 gap-1">{[6, 8, 9, 10, 11, 12, 14, 16, 18, 24, 32, 48, 72].map((size) => <button key={size} type="button" onClick={() => applyToolbarChange({ size, lineHeight: size * 1.2 })} className={classNames('rounded px-2 py-1.5 text-xs hover:bg-primary-tint', selected.size === size && 'bg-primary-tint font-semibold text-primary')}>{size}</button>)}</div>)}
                            {popoverButton('text-color', 'Text colour', 'shape', <div className="space-y-2"><div className="grid grid-cols-6 gap-2">{['#000000', '#334155', '#64748b', '#dc2626', '#ea580c', '#d97706', '#16a34a', '#0891b2', '#2563eb', '#4f46e5', '#9333ea', '#ffffff'].map((color) => <button key={color} type="button" aria-label={color} title={color} onClick={() => updateTextColor(color)} className="size-7 rounded border border-border" style={{ backgroundColor: color }} />)}</div><label className="flex items-center gap-2 text-xs text-muted-text">Hex <input type="text" value={colorDraft} maxLength={7} onChange={(event) => updateTextColor(event.target.value)} className="h-8 min-w-0 flex-1 rounded border border-border px-2 font-mono" /></label></div>)}
                            {popoverButton('text-more', 'More text options', 'more', <div className="space-y-3"><label className="block text-xs text-muted-text">Vertical align<select value={selected.valign} onChange={(event) => applyToolbarChange({ valign: event.target.value as CanvasElement['valign'] })} className="mt-1 h-8 w-full rounded border border-border px-2">{(['top', 'middle', 'bottom'] as const).map((value) => <option key={value} value={value}>{value}</option>)}</select></label><label className="block text-xs text-muted-text">Line spacing (pt)<Input type="number" min={1} max={120} step={0.5} value={selected.lineHeight} onChange={(event) => applyToolbarChange({ lineHeight: Number(event.target.value) })} className="mt-1 h-8" /></label><div className="flex flex-wrap gap-1">{PLACEHOLDERS.map((field) => <button key={field} type="button" onClick={() => insertPlaceholder(field)} className="rounded bg-background px-2 py-1 text-[10px]">{`{${field}}`}</button>)}</div></div> )}
                        </>}
                        {(selected.type === 'rect' || selected.type === 'line' || selected.type === 'boxes') && <>
                            {selected.type !== 'boxes' && popoverButton('stroke-color', 'Stroke colour', 'shape', <label className="block text-xs text-muted-text">Stroke colour<Input type="color" value={selected.strokeColor} onChange={(event) => applyToolbarChange({ strokeColor: event.target.value })} className="mt-1 h-8 w-full p-1" /></label>)}
                            {selected.type === 'rect' && popoverButton('fill-color', 'Fill colour', 'shape', <div className="space-y-2"><label className="block text-xs text-muted-text">Fill colour<Input type="color" value={selected.fill ?? '#ffffff'} onChange={(event) => applyToolbarChange({ fill: event.target.value })} className="mt-1 h-8 w-full p-1" /></label><Button type="button" variant="outline" size="sm" onClick={() => applyToolbarChange({ fill: null })}>No fill</Button></div>)}
                            {popoverButton('shape-style', selected.type === 'boxes' ? 'Writing box settings' : 'Stroke width', 'shape', <div className="space-y-2">{selected.type === 'boxes' && <>{popoverField('Count', selected.count ?? 1, 1, 20, 1, (value) => applyToolbarChange({ count: value, w: value * (selected.cellW ?? 1) }))}{popoverField('Cell width (mm)', selected.cellW ?? 1, 1, 100, 0.1, (value) => applyToolbarChange({ cellW: value, w: (selected.count ?? 1) * value }))}{popoverField('Cell height (mm)', selected.cellH ?? 1, 1, 100, 0.1, (value) => applyToolbarChange({ cellH: value, h: value }))}</>}{popoverField('Stroke width (pt)', selected.strokeWidth ?? 0.5, 0, 5, 0.1, (value) => applyToolbarChange({ strokeWidth: value }))}{selected.type === 'line' && <label className="flex items-center justify-between text-xs text-muted-text">Orientation<select value={selected.orientation} onChange={(event) => setLineOrientation(event.target.value as 'horizontal' | 'vertical')} className="h-8 rounded border border-border px-2"><option value="horizontal">Horizontal</option><option value="vertical">Vertical</option></select></label>}</div>)}
                        </>}
                        <span className="w-full border-t border-border" />
                        {popoverButton('position', 'Position', 'position', <div className="grid grid-cols-2 gap-2">{(['x', 'y', 'w', 'h'] as const).map((key) => <label key={key} className="text-xs text-muted-text">{key.toUpperCase()} (mm)<Input type="number" step={0.1} min={key === 'w' || key === 'h' ? 1 : 0} max={key === 'x' || key === 'w' ? 210 : 297} value={selected[key]} onChange={(event) => applyToolbarChange({ [key]: Math.round(Number(event.target.value) * 10) / 10 })} className="mt-1 h-8 px-2" /></label>)}</div>)}
                        {popoverButton('layers', 'Layer order', 'layers', <div className="grid grid-cols-2 gap-2">{([['front', 'To front'], ['forward', 'Forward'], ['backward', 'Backward'], ['back', 'To back']] as const).map(([direction, label]) => <Button key={direction} type="button" size="sm" variant="outline" onClick={() => { reorderSelection(direction); setToolbarPopover(null); }}>{label}</Button>)}</div>)}
                    </div>}
                </div>}
            </div>

            <div className={classNames('flex items-stretch', isFullscreen ? 'min-h-0 flex-1' : 'min-h-[calc(100vh-7rem)]')}>
                <nav className="flex w-[72px] shrink-0 flex-col items-center gap-1 border-r border-border bg-surface py-2" role="tablist" aria-label="Editor tools">
                    {([
                        ['elements', 'Elements', 'shape'],
                        ['text', 'Text', 'text'],
                        ['shapes', 'Shapes', 'shape'],
                        ['images', 'Images', 'image'],
                        ['blocks', 'Blocks', 'block'],
                        ['layers', 'Layers', 'layers'],
                    ] as const).map(([tab, label, icon]) => (
                        <button key={tab} type="button" role="tab" aria-selected={leftTab === tab} aria-label={label} title={label}
                            onClick={() => setLeftTab(leftTab === tab ? null : tab)}
                            className={classNames('flex h-14 w-[60px] flex-col items-center justify-center gap-1 rounded-lg text-[10px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', leftTab === tab ? 'bg-primary-tint text-primary' : 'text-muted-text hover:bg-background')}>
                            <EditorIcon name={icon} />{label}
                        </button>
                    ))}
                </nav>
                {leftTab && <aside className="w-[280px] shrink-0 overflow-y-auto border-r border-border bg-surface p-4 shadow-[var(--surface-shadow)]" aria-label={`${leftTab} panel`}>
                    <div className="mb-4 flex items-center justify-between">
                        <h2 className="text-sm font-bold capitalize text-ink">{leftTab}</h2>
                        <EditorIconButton icon="close" label="Close panel" onClick={() => setLeftTab(null)} />
                    </div>
                    {leftTab === 'elements' && <div className="grid grid-cols-2 gap-2">
                        {(['text', 'rect', 'line', 'boxes', 'image'] as const).map((type) => <button key={type} type="button" onClick={() => type === 'image' ? addElement('image', undefined, 'uum-logo') : addElement(type)} className="min-h-16 rounded-lg border border-border p-2 text-xs font-medium capitalize text-ink hover:border-primary hover:bg-primary-tint">{type === 'boxes' ? 'Writing boxes' : type}</button>)}
                    </div>}
                    {leftTab === 'text' && <div className="space-y-4">
                        <p className="text-xs text-muted-text">Choose a text style or add a field to the page.</p>
                        <div className="grid grid-cols-2 gap-2">{TEXT_PRESETS.map((preset) => <button key={preset.label} type="button" draggable onDragStart={(event) => addTextAt(event, preset.label)} onClick={() => addElement('text', preset.content)} className="rounded-lg border border-border px-2 py-2 text-left text-xs font-semibold text-ink hover:border-primary hover:bg-primary-tint">{preset.label}</button>)}</div>
                        <div><h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-text">Fields</h3><div className="flex flex-wrap gap-1">{PLACEHOLDERS.map((field) => <button key={field} type="button" onClick={() => addElement('text', `{${field}}`)} className="rounded bg-background px-2 py-1 text-[10px]">{field}</button>)}</div></div>
                    </div>}
                    {leftTab === 'shapes' && <div className="grid grid-cols-2 gap-2">{([
                        ['rect', 'Rectangle'], ['line', 'Line'], ['boxes', 'Writing boxes'],
                    ] as const).map(([type, label]) => <button key={type} type="button" draggable onDragStart={(event) => { event.dataTransfer.setData('application/x-eqms-canvas', type); event.dataTransfer.effectAllowed = 'copy'; }} onClick={() => addElement(type)} className="min-h-16 rounded-lg border border-border p-2 text-xs font-medium text-ink hover:border-primary hover:bg-primary-tint">{label}</button>)}</div>}
                    {leftTab === 'images' && <div className="space-y-3">
                        <label className="flex h-10 cursor-pointer items-center justify-center rounded-lg bg-primary text-xs font-semibold text-surface hover:bg-primary-hover">{imageBusy ? 'Uploading…' : 'Upload image'}<input type="file" accept="image/png,image/jpeg" className="sr-only" disabled={imageBusy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void addUploadedImage(file); event.currentTarget.value = ''; }} /></label>
                        {imageLibrary.map((assetId) => <button key={assetId} type="button" draggable onDragStart={(event) => { event.dataTransfer.setData('application/x-eqms-canvas', `image:${assetId}`); event.dataTransfer.effectAllowed = 'copy'; }} onClick={() => addElement('image', undefined, assetId)} className="block w-full truncate rounded-md border border-border px-2 py-2 text-left text-xs text-ink hover:bg-background">{assetId === 'uum-logo' ? 'UUM logo' : `Image ${assetId.slice(0, 8)}`}</button>)}
                    </div>}
                    {leftTab === 'blocks' && <div className="space-y-2">{STARTER_BLOCKS.filter((block) => block.canvas === canvas).map((block) => <button key={block.label} type="button" onClick={() => insertStarterBlock(block)} className="w-full rounded-lg border border-border px-3 py-2 text-left text-xs font-semibold text-ink hover:border-primary hover:bg-primary-tint">{block.label}</button>)}</div>}
                    {leftTab === 'layers' && <div className="space-y-3">
                        <p className="text-xs text-muted-text">Select a layer to reach overlapping elements, or Alt-click the canvas to cycle through them.</p>
                        <div className="grid grid-cols-2 gap-1">{([['front', 'To front'], ['forward', 'Forward'], ['backward', 'Backward'], ['back', 'To back']] as const).map(([direction, label]) => <button key={direction} type="button" disabled={selectedIds.length === 0} onClick={() => reorderSelection(direction)} className="rounded border border-border px-2 py-2 text-[10px] font-semibold disabled:opacity-40">{label}</button>)}</div>
                        <div className="space-y-1">{[...elements].reverse().map((element) => <div key={element.id} className={classNames('flex items-center gap-1 rounded border p-1', selectedIds.includes(element.id) ? 'border-primary bg-primary-tint' : 'border-border')}>
                            <button type="button" onClick={() => selectElement(element.id)} className="min-w-0 flex-1 truncate px-1 py-1 text-left text-[11px] font-medium">{element.content?.slice(0, 24) || `${element.type === 'boxes' ? 'Writing boxes' : element.type} ${elements.filter((item) => item.type === element.type).indexOf(element) + 1}`}{element.groupId ? ' · group' : ''}</button>
                            <button type="button" aria-label={element.hidden ? 'Show layer' : 'Hide layer'} title={element.hidden ? 'Show layer' : 'Hide layer'} onClick={() => commit({ ...document, [canvas]: { elements: elements.map((item) => item.id === element.id ? { ...item, hidden: !item.hidden } : item) } })} className="px-1 text-xs">{element.hidden ? '○' : '●'}</button>
                            <button type="button" aria-label={element.locked ? 'Unlock layer' : 'Lock layer'} title={element.locked ? 'Unlock layer' : 'Lock layer'} onClick={() => commit({ ...document, [canvas]: { elements: elements.map((item) => item.id === element.id ? { ...item, locked: !item.locked } : item) } })} className="px-1 text-xs">{element.locked ? '🔒' : '◇'}</button>
                        </div>)}</div>
                    </div>}
                </aside>}
                {false && <aside aria-label="Legacy elements panel">
                    <div className="flex gap-2" role="tablist" aria-label="Editor sidebar">
                        {(['elements', 'layers'] as const).map((tab) => (
                            <button key={tab} type="button" role="tab" aria-selected={leftTab === tab} onClick={() => setLeftTab(tab)}
                                className={classNames('rounded-lg px-3 py-2 text-xs font-semibold capitalize', leftTab === tab ? 'bg-primary text-surface' : 'bg-background text-muted-text')}>
                                {tab}
                            </button>
                        ))}
                    </div>
                    {leftTab === 'elements' && <div className="space-y-4">
                    <div>
                        <h2 className="text-sm font-bold text-ink">Elements</h2>
                        <p className="mt-1 text-xs text-muted-text">Select to add, or drag onto the page.</p>
                    </div>
                    <section>
                        <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-text">Blocks</h3>
                        <div className="grid grid-cols-2 gap-2">
                            {STARTER_BLOCKS.filter((block) => block.canvas === canvas).map((block) => (
                                <button key={block.label} type="button" onClick={() => insertStarterBlock(block)}
                                    className="rounded-lg border border-border px-2 py-2 text-left text-xs font-semibold text-ink hover:border-primary hover:bg-primary-tint">
                                    {block.label}
                                </button>
                            ))}
                        </div>
                    </section>
                    <section>
                        <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-text">Text</h3>
                        <div className="grid grid-cols-2 gap-2">
                            {TEXT_PRESETS.map((preset) => (
                                <button
                                    key={preset.label}
                                    type="button"
                                    draggable
                                    onDragStart={(event) => addTextAt(event, preset.label)}
                                    onClick={() => addElement('text', preset.content)}
                                    className="rounded-lg border border-border px-2 py-2 text-xs font-semibold text-ink hover:border-primary hover:bg-primary-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                >
                                    {preset.label}
                                </button>
                            ))}
                        </div>
                    </section>
                    <section>
                        <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-text">Shapes</h3>
                        <div className="grid grid-cols-3 gap-2">
                            {([
                                ['rect', 'Rectangle'],
                                ['line', 'Line'],
                                ['boxes', 'Writing boxes'],
                            ] as const).map(([type, label]) => (
                                <button key={type} type="button" draggable onDragStart={(event) => {
                                    event.dataTransfer.setData('application/x-eqms-canvas', type);
                                    event.dataTransfer.effectAllowed = 'copy';
                                }} onClick={() => addElement(type)} className="min-h-16 rounded-lg border border-border p-2 text-center text-[11px] font-medium text-ink hover:border-primary hover:bg-primary-tint">
                                    {label}
                                </button>
                            ))}
                        </div>
                    </section>
                    <section>
                        <div className="mb-2 flex items-center justify-between">
                            <h3 className="text-[11px] font-bold uppercase tracking-wide text-muted-text">Images</h3>
                            <label className="cursor-pointer rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-surface hover:bg-primary-hover">
                                {imageBusy ? 'Uploading…' : 'Upload'}
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg"
                                    className="sr-only"
                                    disabled={imageBusy}
                                    onChange={(event) => {
                                        const file = event.target.files?.[0];
                                        if (file) void addUploadedImage(file, selected?.type === 'image' ? selected.id : undefined);
                                        event.currentTarget.value = '';
                                    }}
                                />
                            </label>
                        </div>
                        <div className="space-y-1">
                            {imageLibrary.map((assetId) => (
                                <button key={assetId} type="button" draggable onDragStart={(event) => {
                                    event.dataTransfer.setData('application/x-eqms-canvas', `image:${assetId}`);
                                    event.dataTransfer.effectAllowed = 'copy';
                                }} onClick={() => addElement('image', undefined, assetId)} className="w-full truncate rounded-md border border-border px-2 py-1.5 text-left text-xs text-ink hover:bg-background">
                                    {assetId === 'uum-logo' ? 'UUM logo' : `Image ${assetId.slice(0, 8)}`}
                                </button>
                            ))}
                        </div>
                    </section>
                    <section>
                        <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-text">Fields</h3>
                        <p className="mb-2 text-[11px] leading-4 text-muted-text">Adds a text element with the selected placeholder.</p>
                        <div className="flex flex-wrap gap-1">
                            {PLACEHOLDERS.map((field) => (
                                <button key={field} type="button" onClick={() => addElement('text', `{${field}}`)} className="rounded-md bg-background px-2 py-1 text-[10px] font-medium text-ink hover:bg-primary-tint">
                                    {field}
                                </button>
                            ))}
                        </div>
                    </section>
                    </div>}
                    {leftTab === 'layers' && <div className="space-y-3">
                        <div>
                            <h2 className="text-sm font-bold text-ink">Layers</h2>
                            <p className="mt-1 text-xs text-muted-text">Topmost elements appear first.</p>
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                            {([
                                ['front', 'To front'],
                                ['forward', 'Forward'],
                                ['backward', 'Backward'],
                                ['back', 'To back'],
                            ] as const).map(([direction, label]) => (
                                <button key={direction} type="button" disabled={selectedIds.length === 0} onClick={() => reorderSelection(direction)}
                                    className="rounded border border-border px-2 py-1 text-[10px] font-semibold disabled:opacity-40">{label}</button>
                            ))}
                        </div>
                        <div className="space-y-1">
                            {[...elements].reverse().map((element) => (
                                <div key={element.id} className={classNames('flex items-center gap-1 rounded border p-1', selectedIds.includes(element.id) ? 'border-primary bg-primary-tint' : 'border-border')}>
                                    <button type="button" onClick={() => selectElement(element.id)} className="min-w-0 flex-1 truncate text-left text-[11px] font-medium">
                                        {element.content?.slice(0, 24) || element.type}{element.groupId ? ' · group' : ''}
                                    </button>
                                    <button type="button" aria-label={element.hidden ? 'Show layer' : 'Hide layer'} title={element.hidden ? 'Show' : 'Hide'} onClick={() => commit({
                                        ...document,
                                        [canvas]: { elements: elements.map((item) => item.id === element.id ? { ...item, hidden: !item.hidden } : item) },
                                    })} className="px-1 text-[10px]">{element.hidden ? '○' : '●'}</button>
                                    <button type="button" aria-label={element.locked ? 'Unlock layer' : 'Lock layer'} title={element.locked ? 'Unlock' : 'Lock'} onClick={() => commit({
                                        ...document,
                                        [canvas]: { elements: elements.map((item) => item.id === element.id ? { ...item, locked: !item.locked } : item) },
                                    })} className="px-1 text-[10px]">{element.locked ? '🔒' : '◇'}</button>
                                </div>
                            ))}
                        </div>
                    </div>}
                    {selectedIds.length > 1 && <section className="space-y-2 border-t border-border pt-3">
                        <h3 className="text-[11px] font-bold uppercase tracking-wide text-muted-text">Selection ({selectedIds.length})</h3>
                        <div className="grid grid-cols-3 gap-1">
                            {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((direction) => (
                                <button key={direction} type="button" onClick={() => alignSelected(direction)} className="rounded border border-border px-1 py-1 text-[10px] capitalize">{direction}</button>
                            ))}
                        </div>
                        <div className="flex gap-1">
                            <button type="button" onClick={() => distributeSelected('x')} disabled={selectedIds.length < 3} className="flex-1 rounded border border-border px-1 py-1 text-[10px] disabled:opacity-40">Distribute H</button>
                            <button type="button" onClick={() => distributeSelected('y')} disabled={selectedIds.length < 3} className="flex-1 rounded border border-border px-1 py-1 text-[10px] disabled:opacity-40">Distribute V</button>
                        </div>
                        <div className="flex gap-1">
                            <button type="button" onClick={toggleGroup} className="flex-1 rounded border border-border px-2 py-1 text-[10px] font-semibold">Group</button>
                            <button type="button" onClick={copySelection} className="flex-1 rounded border border-border px-2 py-1 text-[10px] font-semibold">Copy</button>
                            <button type="button" onClick={deleteSelected} className="flex-1 rounded border border-danger px-2 py-1 text-[10px] font-semibold text-danger">Delete</button>
                        </div>
                    </section>}
                    {selectedIds.length === 1 && selected?.groupId && <button type="button" onClick={toggleGroup} className="w-full rounded border border-border px-2 py-2 text-xs font-semibold">Ungroup selection</button>}
                </aside>}

                <section ref={canvasSectionRef} className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background" aria-label="Template canvas">
                    <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-10">
                        <div className="relative mx-auto" style={{ width: scaledWidth, height: scaledHeight }}>
                            <div
                                ref={pageRef}
                                className="absolute left-0 top-0 overflow-hidden bg-white shadow-[var(--surface-shadow)]"
                                style={{
                                    width: pageWidth,
                                    height: 297 * MM_TO_PX,
                                    backgroundColor: '#ffffff',
                                    transform: `scale(${zoom})`,
                                    transformOrigin: 'top left',
                                    backgroundImage: gridEnabled ? 'linear-gradient(to right, rgb(var(--primary-rgb) / 0.12) 1px, transparent 1px), linear-gradient(to bottom, rgb(var(--primary-rgb) / 0.12) 1px, transparent 1px)' : undefined,
                                    backgroundSize: `${5 * MM_TO_PX}px ${5 * MM_TO_PX}px`,
                                    touchAction: 'none',
                                }}
                                onPointerDown={(event) => {
                                    if (event.target === event.currentTarget) {
                                        const rect = event.currentTarget.getBoundingClientRect();
                                        const x = (event.clientX - rect.left) / (MM_TO_PX * zoom);
                                        const y = (event.clientY - rect.top) / (MM_TO_PX * zoom);
                                        marqueeStartRef.current = { pointerId: event.pointerId, x, y, additive: event.shiftKey };
                                        event.currentTarget.setPointerCapture(event.pointerId);
                                        setMarquee({ x, y, w: 0, h: 0 });
                                        if (!event.shiftKey) selectElement(null);
                                        setEditingId(null);
                                    }
                                }}
                                onPointerMove={onPagePointerMove}
                                onPointerUp={finishGesture}
                                onPointerCancel={finishGesture}
                                onDoubleClick={(event) => {
                                    if (editingId) return;
                                    const rect = event.currentTarget.getBoundingClientRect();
                                    const x = (event.clientX - rect.left) / (MM_TO_PX * zoom);
                                    const y = (event.clientY - rect.top) / (MM_TO_PX * zoom);
                                    const target = [...pageStart].reverse().find((element) => !element.hidden
                                        && x >= element.x && x <= element.x + element.w
                                        && y >= element.y && y <= element.y + element.h);
                                    if (target?.type === 'text' && !target.locked) {
                                        selectElement(target.id);
                                        startTextEdit(target);
                                    }
                                }}
                                onDragOver={(event) => event.preventDefault()}
                                onDrop={dropPaletteItem}
                            >
                                {canvas === 'inner' && (
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute left-0 right-0 flex items-center justify-center bg-transparent text-center text-sm font-medium text-muted-text"
                                        style={{
                                            top: document.page.margins.top * 10 * MM_TO_PX,
                                            height: Math.max(0, (297 - document.page.margins.top * 10 - document.page.margins.bottom * 10) * MM_TO_PX),
                                        }}
                                    >
                                        <div className="w-full max-w-xl px-8 text-left opacity-50">
                                            <div className="mb-1 text-center text-[10px] font-semibold uppercase tracking-wide">Question layout preview</div>
                                            <div style={{ fontSize: `${document.page.fontSize}pt`, lineHeight: document.page.lineSpacing }}>
                                                <div className="flex items-start" style={{ marginTop: document.questions.spaceBeforeQuestionMm * MM_TO_PX }}>
                                                    <span className="shrink-0">{previewQuestionLabel}</span>
                                                    <span className="shrink-0" style={{ width: `${document.questions.questionNumberGapMm}mm` }} />
                                                    <span>Explain the purpose of an assessment.</span>
                                                </div>
                                                <div className="flex items-start" style={{ marginTop: document.questions.spaceBeforePartMm * MM_TO_PX, marginLeft: '6mm' }}>
                                                    <span className="shrink-0">{previewPartLabel}</span>
                                                    <span className="shrink-0" style={{ width: `${document.questions.questionNumberGapMm}mm` }} />
                                                    <span>Give one relevant example.</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                                {marginsEnabled && (
                                    <>
                                        <div className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-primary" style={{ top: document.page.margins.top * 10 * MM_TO_PX }} />
                                        <div className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-primary" style={{ top: (297 - document.page.margins.bottom * 10) * MM_TO_PX }} />
                                        <div className="pointer-events-none absolute bottom-0 top-0 border-l border-dashed border-primary" style={{ left: document.page.margins.left * 10 * MM_TO_PX }} />
                                        <div className="pointer-events-none absolute bottom-0 top-0 border-l border-dashed border-primary" style={{ left: (210 - document.page.margins.right * 10) * MM_TO_PX }} />
                                    </>
                                )}
                                {marquee && (
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute border border-primary bg-primary-tint/10"
                                        style={{
                                            left: Math.min(marquee.x, marquee.x + marquee.w) * MM_TO_PX,
                                            top: Math.min(marquee.y, marquee.y + marquee.h) * MM_TO_PX,
                                            width: Math.abs(marquee.w) * MM_TO_PX,
                                            height: Math.abs(marquee.h) * MM_TO_PX,
                                        }}
                                    />
                                )}
                                {pageStart.map((element) => {
                                    if (element.hidden) return null;
                                    const current = gesture?.latestElements.find((item) => item.id === element.id)
                                        ?? (gesture?.latest.id === element.id ? gesture.latest : element);
                                    const chosen = selectedIds.includes(element.id);
                                    const locked = element.locked;
                                    const style: React.CSSProperties = {
                                        position: 'absolute',
                                        left: current.x * MM_TO_PX,
                                        top: current.y * MM_TO_PX,
                                        width: current.w * MM_TO_PX,
                                        height: current.h * MM_TO_PX,
                                        boxSizing: 'border-box',
                                        cursor: locked ? 'default' : gesture?.latestElements.some((item) => item.id === element.id) ? 'grabbing' : 'move',
                                        outline: chosen ? '2px solid var(--primary)' : undefined,
                                        outlineOffset: 1,
                                        userSelect: 'none',
                                    };
                                    return (
                                        <div
                                            key={element.id}
                                            role="button"
                                            tabIndex={0}
                                            aria-label={`${element.type} element${locked ? ', locked' : ''}`}
                                            className={classNames(chosen && 'z-20')}
                                            style={style}
                                            onPointerDown={(event) => beginGesture(event, element, 'move')}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter' && element.type === 'text') startTextEdit(element);
                                            }}
                                        >
                                            {current.type === 'text' && (
                                                editingId === current.id
                                                    ? <textarea ref={textEditorRef} autoFocus maxLength={600} value={editText} onChange={(event) => setEditText(event.target.value)} onBlur={(event) => {
                                                        if (event.relatedTarget instanceof Node && toolbarRef.current?.contains(event.relatedTarget)) return;
                                                        finishTextEdit(true);
                                                    }} onKeyDown={(event) => {
                                                        if (event.key === 'Escape') { event.preventDefault(); finishTextEdit(false); }
                                                        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); finishTextEdit(true); }
                                                    }} className="h-full w-full resize-none border-0 bg-surface/95 p-0 text-sm outline-none" aria-label="Edit text element" />
                                                    : <CanvasElementContent element={current} />
                                            )}
                                            {current.type !== 'text' && <CanvasElementContent element={current} />}
                                            {chosen && (
                                                <>
                                                    {locked && <span className="absolute -left-2 -top-5 rounded bg-primary px-1.5 py-0.5 text-[9px] font-bold text-surface">Locked</span>}
                                                    {textOverflow(current) && <span className="absolute -right-2 -top-5 rounded bg-warning px-1.5 py-0.5 text-[9px] font-bold text-surface">May overflow</span>}
                                                    {!locked && (['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map((handle) => (
                                                        <button
                                                            key={handle}
                                                            type="button"
                                                            aria-label={`Resize ${handle}`}
                                                            onPointerDown={(event) => beginGesture(event, element, 'resize', handle)}
                                                            className="absolute z-30 size-2.5 rounded-sm border border-primary bg-surface shadow"
                                                            style={{
                                                                left: handle.includes('w') ? -5 : handle.includes('e') ? 'calc(100% - 5px)' : 'calc(50% - 5px)',
                                                                top: handle.includes('n') ? -5 : handle.includes('s') ? 'calc(100% - 5px)' : 'calc(50% - 5px)',
                                                                cursor: `${handle}-resize`,
                                                            }}
                                                        />
                                                    ))}
                                                </>
                                            )}
                                        </div>
                                    );
                                })}
                                {guidesEnabled && gesture?.guides.x !== undefined && (
                                    <div className="pointer-events-none absolute bottom-0 top-0 z-40 border-l border-primary" style={{ left: gesture.guides.x * MM_TO_PX }} />
                                )}
                                {guidesEnabled && gesture?.guides.y !== undefined && (
                                    <div className="pointer-events-none absolute left-0 right-0 z-40 border-t border-primary" style={{ top: gesture.guides.y * MM_TO_PX }} />
                                )}
                            </div>
                            <div className="pointer-events-none absolute -left-8 top-0 h-full text-[8px] text-muted-text" style={{ transform: `scale(${zoom})`, transformOrigin: 'top right' }}>
                                {Array.from({ length: 30 }).map((_, index) => (
                                    <span key={index} className="absolute right-0 border-r border-primary pr-1" style={{ top: index * 10 * MM_TO_PX, height: 1, width: 18 }}>{index * 10}</span>
                                ))}
                            </div>
                            <div className="pointer-events-none absolute left-0 -top-5 flex text-[8px] text-muted-text" style={{ transform: `scale(${zoom})`, transformOrigin: 'bottom left' }}>
                                {Array.from({ length: 22 }).map((_, index) => (
                                    <span key={index} className="absolute top-0 border-t border-primary pt-0.5" style={{ left: index * 10 * MM_TO_PX, width: 1, height: 12 }}>{index * 10}</span>
                                ))}
                            </div>
                        </div>
                    </div>
                    <footer className="flex h-12 shrink-0 items-center justify-between gap-2 border-t border-border bg-surface px-3">
                        <div className="flex h-8 items-center rounded-md border border-border p-0.5" role="tablist" aria-label="Template page">
                            {([['cover', 'Cover'], ['inner', 'Inner pages']] as const).map(([key, label]) => (
                                <button key={key} type="button" role="tab" aria-selected={canvas === key} onClick={() => { setCanvas(key); selectElement(null); }}
                                    className={classNames('h-7 rounded px-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', canvas === key ? 'bg-primary text-surface' : 'text-muted-text hover:bg-background')}>{label}</button>
                            ))}
                        </div>
                        <div className="hidden items-center gap-1 md:flex">
                            <EditorIconButton icon="snap" label="Snap" pressed={snapEnabled} onClick={() => setSnapEnabled(!snapEnabled)} />
                            <EditorIconButton icon="grid" label="Grid" title="Toggle 5 mm grid" pressed={gridEnabled} onClick={() => setGridEnabled(!gridEnabled)} />
                            <EditorIconButton icon="margins" label="Margins" pressed={marginsEnabled} onClick={() => setMarginsEnabled(!marginsEnabled)} />
                            <EditorIconButton icon="guides" label="Guides" pressed={guidesEnabled} onClick={() => setGuidesEnabled(!guidesEnabled)} />
                        </div>
                        <div className="flex items-center gap-0.5">
                            <EditorIconButton icon="minus" label="Zoom out" onClick={() => setManualZoom(Math.max(0.25, Math.round((zoom - 0.05) * 100) / 100))} />
                            <button type="button" title="Reset zoom to 100%" aria-label={`Zoom ${Math.round(zoom * 100)} percent; reset to 100%`} onClick={() => setManualZoom(1)} className="min-w-12 rounded px-1 text-center text-xs font-medium text-muted-text hover:bg-background">{Math.round(zoom * 100)}%</button>
                            <EditorIconButton icon="plus" label="Zoom in" onClick={() => setManualZoom(Math.min(3, Math.round((zoom + 0.05) * 100) / 100))} />
                            <EditorIconButton icon="fit" label="Fit to width" title="Fit page to workspace width" onClick={fitToWidth} />
                        </div>
                    </footer>
                    {notice && <p className="border-t border-border bg-warning-bg px-4 py-2 text-xs text-warning" role="status">{notice}</p>}
                </section>

                {effectiveElement && false && <aside aria-label="Legacy Properties panel">
                    {effectiveElement ? (
                        <>
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="text-sm font-bold text-ink">Properties</h2>
                                    <p className="mt-1 text-xs capitalize text-muted-text">{effectiveElement.type} element</p>
                                </div>
                                <div className="flex gap-1">
                                    <Button type="button" size="sm" variant="outline" onClick={toggleSelectedLock}>{effectiveElement.locked ? 'Unlock' : 'Lock'}</Button>
                                    <Button type="button" size="sm" variant="outline" onClick={duplicateSelected} disabled={effectiveElement.locked}>Duplicate</Button>
                                    <Button type="button" size="sm" variant="outline" onClick={deleteSelected} disabled={effectiveElement.locked}>Delete</Button>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                {(['x', 'y', 'w', 'h'] as const).map((key) => (
                                    <label key={key} className="text-xs font-medium text-muted-text">
                                        {key.toUpperCase()} (mm)
                                        <Input type="number" step={0.1} min={key === 'w' || key === 'h' ? 1 : 0} max={key === 'x' || key === 'w' ? 210 : 297} value={effectiveElement[key]} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ [key]: Math.round(Number(event.target.value) * 10) / 10 })} className="mt-1 h-9 px-2" />
                                    </label>
                                ))}
                            </div>
                            <div>
                                <p className="mb-1.5 text-xs font-semibold text-muted-text">Align to page</p>
                                <div className="grid grid-cols-3 gap-1">
                                    {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((direction) => (
                                        <button key={direction} type="button" onClick={() => alignSelected(direction)} disabled={effectiveElement.locked} className="rounded-md border border-border px-1 py-1.5 text-[10px] capitalize text-ink hover:bg-background disabled:opacity-50">{direction}</button>
                                    ))}
                                </div>
                            </div>
                            {effectiveElement.type === 'text' && (
                                <div className="space-y-3 border-t border-border pt-3">
                                    <label className="block text-xs font-medium text-muted-text">Text
                                        <textarea value={propertyText} maxLength={600} disabled={effectiveElement.locked} onChange={(event) => setPropertyText(event.target.value)} onBlur={() => {
                                            if (propertyText !== effectiveElement.content) mutateSelected({ content: propertyText });
                                        }} className="mt-1 min-h-20 w-full rounded-lg border border-border p-2 text-sm" />
                                    </label>
                                    <div className="flex flex-wrap gap-1">
                                        {PLACEHOLDERS.map((field) => (
                                            <button key={field} type="button" disabled={effectiveElement.locked} onMouseDown={(event) => event.preventDefault()} onClick={() => setPropertyText((text) => `${text}{${field}}`.slice(0, 600))} className="rounded bg-background px-1.5 py-1 text-[9px] text-ink disabled:opacity-50">{field}</button>
                                        ))}
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <label className="text-xs font-medium text-muted-text">Font
                                            <select value={effectiveElement.font} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ font: event.target.value })} className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs">
                                                {(['times', 'helvetica', 'palatino', 'courier', 'lmodern'] as const).map((font) => <option key={font} value={font}>{font}</option>)}
                                            </select>
                                        </label>
                                        <label className="text-xs font-medium text-muted-text">Size (pt)
                                            <Input type="number" min={6} max={72} step={0.5} value={effectiveElement.size} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ size: Number(event.target.value), lineHeight: Number(event.target.value) * 1.2 })} className="mt-1 h-9 px-2" />
                                        </label>
                                        <label className="text-xs font-medium text-muted-text">Line height (pt)
                                            <Input type="number" min={1} step={0.5} value={effectiveElement.lineHeight} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ lineHeight: Number(event.target.value) })} className="mt-1 h-9 px-2" />
                                        </label>
                                        <label className="text-xs font-medium text-muted-text">Color
                                            <Input type="color" value={effectiveElement.color} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ color: event.target.value })} className="mt-1 h-9 p-1" />
                                        </label>
                                    </div>
                                    <label className="block text-xs font-medium text-muted-text">Alignment
                                        <select value={effectiveElement.align} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ align: event.target.value as CanvasElement['align'] })} className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs">
                                            {(['left', 'center', 'right', 'justify'] as const).map((align) => <option key={align} value={align}>{align}</option>)}
                                        </select>
                                    </label>
                                    <label className="block text-xs font-medium text-muted-text">Vertical alignment
                                        <select value={effectiveElement.valign} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ valign: event.target.value as CanvasElement['valign'] })} className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs">
                                            {(['top', 'middle', 'bottom'] as const).map((align) => <option key={align} value={align}>{align}</option>)}
                                        </select>
                                    </label>
                                    <div className="flex flex-wrap gap-2 text-xs">
                                        {(['bold', 'italic', 'underline'] as const).map((style) => (
                                            <label key={style} className="flex items-center gap-1 capitalize">
                                                <input type="checkbox" checked={Boolean(effectiveElement[style])} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ [style]: event.target.checked })} />
                                                {style}
                                            </label>
                                        ))}
                                    </div>
                                    {textOverflow(effectiveElement) && <p className="rounded-md bg-warning-bg px-2 py-1 text-[11px] text-warning">Text may overflow this box; check the PDF preview.</p>}
                                </div>
                            )}
                            {effectiveElement.type === 'image' && (
                                <div className="space-y-2 border-t border-border pt-3">
                                    <p className="break-all text-[10px] text-muted-text">Asset: {effectiveElement.assetId}</p>
                                    <label className="inline-flex cursor-pointer rounded-lg border border-border px-3 py-2 text-xs font-semibold text-ink hover:bg-background">
                                        Replace image
                                        <input type="file" accept="image/png,image/jpeg" className="sr-only" disabled={effectiveElement.locked} onChange={(event) => {
                                            const file = event.target.files?.[0];
                                            if (file) void addUploadedImage(file, effectiveElement.id);
                                            event.currentTarget.value = '';
                                        }} />
                                    </label>
                                </div>
                            )}
                            {(effectiveElement.type === 'rect' || effectiveElement.type === 'line' || effectiveElement.type === 'boxes') && (
                                <div className="space-y-2 border-t border-border pt-3">
                                    {effectiveElement.type === 'boxes' && (
                                        <div className="grid grid-cols-2 gap-2">
                                            {([
                                                ['count', 'Count', 1, 20],
                                                ['cellW', 'Cell width', 1, 100],
                                                ['cellH', 'Cell height', 1, 100],
                                            ] as const).map(([key, label, min, max]) => (
                                                <label key={key} className="text-xs font-medium text-muted-text">{label}
                                                    <Input type="number" min={min} max={max} step={key === 'count' ? 1 : 0.1} value={effectiveElement[key]} disabled={effectiveElement.locked} onChange={(event) => {
                                                        const value = Number(event.target.value);
                                                        const count = key === 'count' ? value : effectiveElement.count ?? 1;
                                                        const cellW = key === 'cellW' ? value : effectiveElement.cellW ?? 1;
                                                        const cellH = key === 'cellH' ? value : effectiveElement.cellH ?? 1;
                                                        mutateSelected({
                                                            [key]: value,
                                                            w: count * cellW,
                                                            h: cellH,
                                                        });
                                                    }} className="mt-1 h-9 px-2" />
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                    {effectiveElement.type === 'line' && (
                                        <label className="block text-xs font-medium text-muted-text">Orientation
                                            <select value={effectiveElement.orientation} disabled={effectiveElement.locked} onChange={(event) => {
                                                const orientation = event.target.value as CanvasElement['orientation'];
                                                const bandLimit = canvas === 'inner'
                                                    ? effectiveElement.y >= 297 - document.page.margins.bottom * 10
                                                        ? 297
                                                        : document.page.margins.top * 10
                                                    : 297;
                                                const availableHeight = Math.max(1, bandLimit - effectiveElement.y);
                                                mutateSelected(orientation === 'vertical'
                                                    ? { orientation, w: 1, h: Math.min(Math.max(effectiveElement.w, effectiveElement.h), availableHeight) }
                                                    : { orientation, w: Math.max(effectiveElement.w, effectiveElement.h), h: 1 });
                                            }} className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs">
                                                <option value="horizontal">Horizontal</option>
                                                <option value="vertical">Vertical</option>
                                            </select>
                                        </label>
                                    )}
                                    <label className="block text-xs font-medium text-muted-text">Stroke width (pt)
                                        <Input type="number" min={0} max={5} step={0.1} value={effectiveElement.strokeWidth} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ strokeWidth: Number(event.target.value) })} className="mt-1 h-9 px-2" />
                                    </label>
                                    {effectiveElement.type !== 'boxes' && (
                                        <label className="block text-xs font-medium text-muted-text">Stroke color
                                            <Input type="color" value={effectiveElement.strokeColor} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ strokeColor: event.target.value })} className="mt-1 h-9 p-1" />
                                        </label>
                                    )}
                                    {effectiveElement.type === 'rect' && (
                                        <label className="block text-xs font-medium text-muted-text">Fill
                                            <div className="mt-1 flex items-center gap-2">
                                                <Input type="color" value={effectiveElement.fill ?? '#ffffff'} disabled={effectiveElement.locked} onChange={(event) => mutateSelected({ fill: event.target.value })} className="h-9 p-1" />
                                                <button type="button" disabled={effectiveElement.locked} onClick={() => mutateSelected({ fill: null })} className="text-xs text-primary underline">No fill</button>
                                            </div>
                                        </label>
                                    )}
                                </div>
                            )}
                        </>
                    ) : (
                        <>
                            <div>
                                <h2 className="text-sm font-bold text-ink">Page settings</h2>
                                <p className="mt-1 text-xs text-muted-text">Select an element to edit it, or adjust the page defaults.</p>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                {(['top', 'bottom', 'left', 'right'] as const).map((margin) => (
                                    <label key={margin} className="text-xs font-medium capitalize text-muted-text">{margin} margin (cm)
                                        <Input type="number" min={1} max={5} step={0.1} value={document.page.margins[margin]} onChange={(event) => setMarginValue(margin, Number(event.target.value))} className="mt-1 h-9 px-2" />
                                    </label>
                                ))}
                            </div>
                            <label className="block text-xs font-medium text-muted-text">Page font
                                <select value={document.page.font} onChange={(event) => setPageValue('font', event.target.value)} className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs">
                                    {(['helvetica', 'computer-modern', 'times', 'palatino', 'courier', 'lmodern'] as const).map((font) => <option key={font} value={font}>{font}</option>)}
                                </select>
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                                <label className="text-xs font-medium text-muted-text">Font size (pt)
                                    <select value={document.page.fontSize} onChange={(event) => setPageValue('fontSize', Number(event.target.value))} className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs">
                                        {[10, 11, 12].map((size) => <option key={size} value={size}>{size}</option>)}
                                    </select>
                                </label>
                                <label className="text-xs font-medium text-muted-text">Line spacing
                                    <select value={document.page.lineSpacing} onChange={(event) => setPageValue('lineSpacing', Number(event.target.value))} className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs">
                                        {[1, 1.1, 1.2, 1.5].map((spacing) => <option key={spacing} value={spacing}>{spacing}</option>)}
                                    </select>
                                </label>
                            </div>
                            <label className="block text-xs font-medium text-muted-text">Answer space per mark (cm)
                                <Input type="number" min={0} max={5} step={0.1} value={document.page.answerSpacePerMark} onChange={(event) => setPageValue('answerSpacePerMark', Number(event.target.value))} className="mt-1 h-9 px-2" />
                            </label>
                            <div className="border-t border-border pt-3">
                                <h3 className="mb-2 text-xs font-semibold text-ink">Align selection</h3>
                                <p className="text-[11px] text-muted-text">Use the alignment controls on the right after selecting an element.</p>
                            </div>
                        </>
                    )}
                </aside>}
            </div>
            {showShortcuts && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 p-4" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setShowShortcuts(false);
                }}>
                    <section role="dialog" aria-modal="true" aria-labelledby="shortcuts-title" className="w-full max-w-md rounded-2xl bg-surface p-5 shadow-[var(--surface-shadow)]">
                        <div className="mb-4 flex items-center justify-between">
                            <h2 id="shortcuts-title" className="text-lg font-bold text-ink">Keyboard shortcuts</h2>
                            <button type="button" onClick={() => setShowShortcuts(false)} aria-label="Close shortcuts" className="rounded px-2 py-1 text-muted-text hover:bg-background">✕</button>
                        </div>
                        <dl className="space-y-2 text-sm">
                            {[
                                ['Ctrl/Cmd + C', 'Copy selected elements'],
                                ['Ctrl/Cmd + V', 'Paste on the active page'],
                                ['Ctrl/Cmd + D', 'Duplicate selected element'],
                                ['Ctrl/Cmd + G', 'Group or ungroup selected elements'],
                                ['Ctrl/Cmd + Z', 'Undo'],
                                ['Ctrl/Cmd + Shift + Z / Ctrl + Y', 'Redo'],
                                ['Delete / Backspace', 'Delete selected elements'],
                                ['Arrow keys', 'Nudge by 1 mm'],
                                ['Shift + Arrow keys', 'Nudge by 5 mm'],
                                ['Shift + click / drag', 'Add to selection / marquee select'],
                                ['Double-click text', 'Edit text in place'],
                                ['Escape', 'Clear selection or exit text editing'],
                            ].map(([shortcut, action]) => (
                                <div key={shortcut} className="flex items-center justify-between gap-4">
                                    <dt className="font-medium text-ink">{action}</dt>
                                    <dd className="shrink-0 rounded bg-background px-2 py-1 font-mono text-xs text-muted-text">{shortcut}</dd>
                                </div>
                            ))}
                        </dl>
                        <Button type="button" className="mt-5 w-full" onClick={() => setShowShortcuts(false)}>Close</Button>
                    </section>
                </div>
            )}
            <div className="sr-only" aria-live="polite">{notice}</div>
        </div>
    );
}
