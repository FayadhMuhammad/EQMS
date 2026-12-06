import DOMPurify from 'dompurify';
import { useEffect, useRef, useState } from 'react';

interface QuestionRichTextEditorProps {
    id: string;
    value: string;
    onChange: (content: string) => void;
    placeholder: string;
    height?: number;
    compact?: 'title' | 'description';
}

type TextFormat = 'bold' | 'italic' | 'underline';

const sanitizeOptions = {
    ADD_TAGS: ['b', 'em', 'i', 'u', 'strong', 'math', 'mfrac', 'mfenced', 'mi', 'mn', 'mo', 'mover', 'mroot', 'mrow', 'ms', 'msqrt', 'msub', 'msup', 'mtable', 'mtd', 'mtext', 'mtr', 'munder', 'munderover', 'semantics', 'annotation', 'annotation-xml'],
    ADD_ATTR: ['data-eqms-token', 'encoding', 'xmlns', 'mathvariant', 'display', 'stretchy', 'fence', 'form', 'linethickness', 'columnalign', 'rowalign', 'accent', 'accentunder', 'open', 'close', 'separators', 'lspace', 'rspace', 'movablelimits', 'style'],
    ADD_DATA_URI_TAGS: ['img'],
    FORBID_TAGS: ['a', 'script', 'style', 'iframe', 'form'],
};

function sanitizeContent(content: string): string {
    return DOMPurify.sanitize(content, sanitizeOptions);
}

function escapeHtml(content: string): string {
    return content.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function readActiveFormatting(editor: HTMLDivElement): Record<TextFormat, boolean> {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !editor.contains(selection.anchorNode)) {
        return { bold: false, italic: false, underline: false };
    }

    let element = selection.anchorNode?.nodeType === Node.ELEMENT_NODE
        ? selection.anchorNode as Element
        : selection.anchorNode?.parentElement ?? null;
    const formats: Record<TextFormat, boolean> = { bold: false, italic: false, underline: false };

    while (element && element !== editor) {
        const tag = element.tagName.toLowerCase();
        const style = window.getComputedStyle(element);
        formats.bold ||= tag === 'b' || tag === 'strong' || Number.parseInt(style.fontWeight, 10) >= 600;
        formats.italic ||= tag === 'i' || tag === 'em' || style.fontStyle === 'italic';
        formats.underline ||= tag === 'u' || style.textDecorationLine.includes('underline');
        element = element.parentElement;
    }

    return formats;
}

function FormatButton({
    command,
    label,
    children,
    onCommand,
    onMouseDown,
    active = false,
}: {
    command: string;
    label: string;
    children: React.ReactNode;
    onCommand: (command: string) => void;
    onMouseDown: () => void;
    active?: boolean;
}) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={active}
            onMouseDown={(event) => {
                onMouseDown();
                event.preventDefault();
            }}
            onClick={() => onCommand(command)}
            className={`rounded-md px-2.5 py-1.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? 'bg-warning-bg text-warning ring-1 ring-inset ring-warning' : 'text-muted-text hover:bg-background hover:text-ink'}`}
        >
            {children}
        </button>
    );
}

export default function QuestionRichTextEditor({
    id,
    value,
    onChange,
    placeholder,
    height = 220,
    compact,
}: QuestionRichTextEditorProps) {
    const editorRef = useRef<HTMLDivElement>(null);
    const savedSelection = useRef<Range | null>(null);
    const pendingFormats = useRef<Partial<Record<TextFormat, boolean>>>({});
    const [activeFormats, setActiveFormats] = useState<Record<TextFormat, boolean>>({ bold: false, italic: false, underline: false });
    const cleanValue = sanitizeContent(value);
    const lastSyncedValue = useRef<string | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    useEffect(() => {
        const editor = editorRef.current;
        if (editor && lastSyncedValue.current !== cleanValue) {
            editor.innerHTML = cleanValue;
            lastSyncedValue.current = cleanValue;
        }
    }, [cleanValue]);

    const emitChange = (editor: HTMLDivElement) => {
        const clean = sanitizeContent(editor.innerHTML);
        if (clean !== editor.innerHTML) editor.innerHTML = clean;
        lastSyncedValue.current = clean;
        onChangeRef.current(clean);
        saveSelection();
    };

    const saveSelection = () => {
        const selection = window.getSelection();
        if (!selection?.rangeCount || !editorRef.current?.contains(selection.anchorNode)) return;
        const range = selection.getRangeAt(0);
        savedSelection.current = range.cloneRange();
        const formats = readActiveFormatting(editorRef.current);
        if (range.collapsed) {
            for (const format of ['bold', 'italic', 'underline'] as const) {
                if (pendingFormats.current[format] !== undefined) {
                    formats[format] = pendingFormats.current[format]!;
                }
            }
        }
        setActiveFormats(formats);
    };

    useEffect(() => {
        const updateFormatting = () => {
            const editor = editorRef.current;
            const selection = window.getSelection();
            if (!editor || !selection?.rangeCount || !editor.contains(selection.anchorNode)) return;
            const range = selection.getRangeAt(0);
            const formats = readActiveFormatting(editor);
            if (range.collapsed) {
                for (const format of ['bold', 'italic', 'underline'] as const) {
                    if (pendingFormats.current[format] !== undefined) {
                        formats[format] = pendingFormats.current[format]!;
                    }
                }
            }
            setActiveFormats(formats);
        };
        document.addEventListener('selectionchange', updateFormatting);
        return () => document.removeEventListener('selectionchange', updateFormatting);
    }, []);

    const runCommand = (command: string) => {
        const editor = editorRef.current;
        if (!editor) return;
        const selection = window.getSelection();
        const activeRange = selection?.rangeCount
            && editor.contains(selection.anchorNode)
            && editor.contains(selection.focusNode)
            ? selection.getRangeAt(0).cloneRange()
            : null;
        const savedRange = savedSelection.current
            && editor.contains(savedSelection.current.commonAncestorContainer)
            ? savedSelection.current.cloneRange()
            : null;

        editor.focus();
        if (selection) {
            selection.removeAllRanges();
            const range = activeRange ?? savedRange ?? document.createRange();
            if (!activeRange && !savedRange) {
                range.selectNodeContents(editor);
                range.collapse(false);
            }
            selection.addRange(range);
        }

        const inlineTag = command === 'bold'
            ? 'strong'
            : command === 'italic'
                ? 'em'
                : command === 'underline'
                    ? 'u'
                    : null;
        const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
        const format = command === 'bold' || command === 'italic' || command === 'underline'
            ? command
            : null;
        if (inlineTag && range && !range.collapsed) {
            const selectedText = range.toString();
            const startElement = range.startContainer.nodeType === Node.ELEMENT_NODE
                ? range.startContainer as Element
                : range.startContainer.parentElement;
            const endElement = range.endContainer.nodeType === Node.ELEMENT_NODE
                ? range.endContainer as Element
                : range.endContainer.parentElement;
            const startFormat = startElement?.closest(inlineTag);
            const endFormat = endElement?.closest(inlineTag);

            if (startFormat && startFormat === endFormat && selectedText === startFormat.textContent) {
                const parent = startFormat.parentNode;
                const insertionIndex = parent ? Array.prototype.indexOf.call(parent.childNodes, startFormat) : 0;
                const firstChild = startFormat.firstChild;
                const lastChild = startFormat.lastChild;
                const contents = document.createDocumentFragment();
                while (startFormat.firstChild) contents.append(startFormat.firstChild);
                startFormat.replaceWith(contents);
                if (firstChild && lastChild) {
                    range.setStartBefore(firstChild);
                    range.setEndAfter(lastChild);
                } else if (parent) {
                    range.setStart(parent, insertionIndex);
                    range.collapse(true);
                }
            } else {
                const formatted = document.createElement(inlineTag);
                formatted.append(range.extractContents());
                range.insertNode(formatted);
                range.selectNodeContents(formatted);
            }

            selection?.removeAllRanges();
            if (range) selection?.addRange(range);
            emitChange(editor);
            return;
        }

        const nextFormatState = format && range?.collapsed ? !activeFormats[format] : null;
        if (format && nextFormatState !== null) pendingFormats.current[format] = nextFormatState;
        document.execCommand(command, false);
        emitChange(editor);
        if (format && nextFormatState !== null) {
            setActiveFormats((current) => ({ ...current, [format]: nextFormatState }));
        }
    };

    const minimumEditorHeight = Math.min(height, compact === 'title' ? 48 : compact === 'description' ? 56 : 44);

    return (
        <div className="min-w-0">
            <div
                ref={editorRef}
                id={id}
                role="textbox"
                aria-label={placeholder}
                aria-multiline="true"
                contentEditable
                suppressContentEditableWarning
                data-placeholder={placeholder}
                onInput={(event) => {
                    emitChange(event.currentTarget);
                }}
                onKeyUp={saveSelection}
                onMouseUp={() => {
                    pendingFormats.current = {};
                    saveSelection();
                }}
                onBlur={saveSelection}
                onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return;
                    if (
                        event.key.startsWith('Arrow')
                        || ['Home', 'End', 'PageUp', 'PageDown'].includes(event.key)
                    ) {
                        pendingFormats.current = {};
                    }
                    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
                        const shortcut = event.key.toLowerCase();
                        const command = shortcut === 'i' ? 'italic' : shortcut === 'u' ? 'underline' : null;
                        if (command) {
                            event.preventDefault();
                            runCommand(command);
                            return;
                        }
                    }
                    if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        document.execCommand('insertParagraph', false);
                        emitChange(event.currentTarget);
                    }
                }}
                onPaste={(event) => {
                    event.preventDefault();
                    const clipboard = event.clipboardData;
                    const html = clipboard.getData('text/html');
                    const content = html
                        ? sanitizeContent(html)
                        : clipboard.getData('text/plain')
                            .split(/\r?\n/)
                            .map((line) => escapeHtml(line) || '<br>')
                            .join('<br>');
                    const selection = window.getSelection();
                    const range = selection?.rangeCount ? selection.getRangeAt(0) : document.createRange();
                    if (!selection?.rangeCount && editorRef.current) {
                        range.selectNodeContents(editorRef.current);
                        range.collapse(false);
                    }
                    range.deleteContents();
                    const fragment = range.createContextualFragment(content);
                    const lastNode = fragment.lastChild;
                    range.insertNode(fragment);
                    if (lastNode) {
                        range.setStartAfter(lastNode);
                        range.collapse(true);
                        selection?.removeAllRanges();
                        selection?.addRange(range);
                    }
                    if (editorRef.current) emitChange(editorRef.current);
                }}
                style={{ minHeight: minimumEditorHeight }}
                className="rich-text-field max-w-full overflow-visible px-2 py-2 text-sm leading-6 text-ink outline-none"
            />
            <div role="toolbar" aria-label="Text formatting" className="flex flex-wrap items-center gap-1 border-t border-border px-1 py-1">
                <FormatButton command="bold" label="Bold" onCommand={runCommand} onMouseDown={saveSelection} active={activeFormats.bold}><strong>B</strong></FormatButton>
                <FormatButton command="italic" label="Italic" onCommand={runCommand} onMouseDown={saveSelection} active={activeFormats.italic}><span aria-hidden="true" className="rich-text-italic">I</span></FormatButton>
                <FormatButton command="underline" label="Underline" onCommand={runCommand} onMouseDown={saveSelection} active={activeFormats.underline}><span aria-hidden="true" className="underline">U</span></FormatButton>
                {compact === 'description' && (
                    <>
                        <span aria-hidden="true" className="mx-1 h-5 border-l border-border" />
                        <FormatButton command="insertOrderedList" label="Numbered list" onCommand={runCommand} onMouseDown={saveSelection}>1.</FormatButton>
                        <FormatButton command="insertUnorderedList" label="Bullet list" onCommand={runCommand} onMouseDown={saveSelection}>•</FormatButton>
                    </>
                )}
            </div>
        </div>
    );
}
