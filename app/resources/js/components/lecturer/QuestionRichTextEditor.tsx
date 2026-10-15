import DOMPurify from 'dompurify';
import { useEffect, useRef, useState } from 'react';
import type { MathfieldElement } from 'mathlive';
import 'mathlive/static.css';

interface EditorHandle {
    element: HTMLDivElement;
    insertContent: (content: string) => void;
}

interface QuestionRichTextEditorProps {
    id: string;
    value: string;
    onChange: (content: string) => void;
    placeholder: string;
    height?: number;
    onEditorInit?: (editor: EditorHandle) => void;
    onEditorFocus?: () => void;
    compact?: 'title' | 'description';
}

const sanitizeOptions = {
    ADD_TAGS: ['b', 'em', 'i', 'u', 'strong', 'math', 'mfrac', 'mfenced', 'mi', 'mn', 'mo', 'mover', 'mroot', 'mrow', 'ms', 'msqrt', 'msub', 'msup', 'mtable', 'mtd', 'mtext', 'mtr', 'munder', 'munderover', 'semantics', 'annotation', 'annotation-xml'],
    ADD_ATTR: ['data-eqms-token', 'encoding', 'xmlns', 'mathvariant', 'display', 'stretchy', 'fence', 'form', 'linethickness', 'columnalign', 'rowalign', 'accent', 'accentunder', 'open', 'close', 'separators', 'lspace', 'rspace', 'movablelimits'],
    ADD_DATA_URI_TAGS: ['img'],
    FORBID_TAGS: ['a', 'script', 'style', 'iframe', 'form'],
};

function sanitizeContent(content: string): string {
    return DOMPurify.sanitize(content, sanitizeOptions);
}

function escapeHtml(content: string): string {
    return content.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function FormatButton({
    command,
    label,
    children,
    onCommand,
    onMouseDown,
}: {
    command: string;
    label: string;
    children: React.ReactNode;
    onCommand: (command: string) => void;
    onMouseDown: () => void;
}) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            onMouseDown={(event) => {
                onMouseDown();
                event.preventDefault();
            }}
            onClick={() => onCommand(command)}
            className="rounded-md px-2.5 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
    onEditorInit,
    onEditorFocus,
    compact,
}: QuestionRichTextEditorProps) {
    const editorRef = useRef<HTMLDivElement>(null);
    const savedSelection = useRef<Range | null>(null);
    const mathfieldHost = useRef<HTMLDivElement>(null);
    const mathfield = useRef<MathfieldElement | null>(null);
    const [equationOpen, setEquationOpen] = useState(false);
    const [equationError, setEquationError] = useState('');
    const cleanValue = sanitizeContent(value);
    const lastSyncedValue = useRef<string | null>(null);
    const onChangeRef = useRef(onChange);
    const onEditorInitRef = useRef(onEditorInit);
    onChangeRef.current = onChange;
    onEditorInitRef.current = onEditorInit;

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

    useEffect(() => {
        const editor = editorRef.current;
        const init = onEditorInitRef.current;
        if (!editor || !init) return;

        const handle: EditorHandle = {
            element: editor,
            insertContent: (content) => {
                editor.focus();
                const selection = window.getSelection();
                if (savedSelection.current && selection) {
                    selection.removeAllRanges();
                    selection.addRange(savedSelection.current);
                }

                const range = selection?.rangeCount ? selection.getRangeAt(0) : document.createRange();
                if (!selection?.rangeCount) {
                    range.selectNodeContents(editor);
                    range.collapse(false);
                }
                range.deleteContents();
                const fragment = range.createContextualFragment(sanitizeContent(content));
                const lastNode = fragment.lastChild;
                range.insertNode(fragment);
                if (lastNode) {
                    range.setStartAfter(lastNode);
                    range.collapse(true);
                    selection?.removeAllRanges();
                    selection?.addRange(range);
                    savedSelection.current = range.cloneRange();
                }
                emitChange(editor);
            },
        };

        init(handle);
    }, []);

    useEffect(() => {
        if (!equationOpen || !mathfieldHost.current) return;
        let disposed = false;

        void import('mathlive').then(({ MathfieldElement }) => {
            if (disposed || !mathfieldHost.current) return;
            const field = new MathfieldElement();
            field.setAttribute('aria-label', 'Equation');
            field.style.display = 'block';
            field.style.minHeight = '4rem';
            field.style.width = '100%';
            mathfieldHost.current.replaceChildren(field);
            mathfield.current = field;
            field.focus();
        }).catch((error: unknown) => {
            setEquationError(error instanceof Error ? error.message : 'The equation editor could not be loaded.');
        });

        return () => {
            disposed = true;
            mathfield.current = null;
            mathfieldHost.current?.replaceChildren();
        };
    }, [equationOpen]);

    const saveSelection = () => {
        const selection = window.getSelection();
        if (!selection?.rangeCount || !editorRef.current?.contains(selection.anchorNode)) return;
        savedSelection.current = selection.getRangeAt(0).cloneRange();
    };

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

        document.execCommand(command, false);
        emitChange(editor);
    };

    const insertEquation = () => {
        const mathMl = mathfield.current?.getValue('math-ml').trim();
        if (!mathMl) {
            setEquationError('Enter an equation before inserting it.');
            return;
        }
        const template = document.createElement('template');
        template.innerHTML = mathMl;
        const math = template.content.querySelector('math');
        if (!math) {
            setEquationError('The equation could not be converted to MathML.');
            return;
        }
        const display = document.createElement('div');
        display.append(math);
        display.querySelector('math')?.setAttribute('display', 'block');
        const range = savedSelection.current;
        setEquationOpen(false);
        requestAnimationFrame(() => {
            if (range) savedSelection.current = range;
            const content = display.innerHTML;
            const editor = editorRef.current;
            if (!editor) return;
            editor.focus();
            const selection = window.getSelection();
            if (savedSelection.current && selection) {
                selection.removeAllRanges();
                selection.addRange(savedSelection.current);
            }
            const insertion = selection?.rangeCount ? selection.getRangeAt(0) : document.createRange();
            if (!selection?.rangeCount) {
                insertion.selectNodeContents(editor);
                insertion.collapse(false);
            }
            insertion.deleteContents();
            insertion.insertNode(insertion.createContextualFragment(sanitizeContent(content)));
            emitChange(editor);
            setEquationError('');
        });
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
                onFocus={onEditorFocus}
                onKeyUp={saveSelection}
                onMouseUp={saveSelection}
                onBlur={saveSelection}
                onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return;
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
                className="rich-text-field max-w-full overflow-visible px-2 py-2 text-sm leading-6 text-slate-900 outline-none"
            />
            <div role="toolbar" aria-label="Text formatting" className="flex flex-wrap items-center gap-1 border-t border-slate-100 px-1 py-1">
                <FormatButton command="bold" label="Bold" onCommand={runCommand} onMouseDown={saveSelection}><strong>B</strong></FormatButton>
                <FormatButton command="italic" label="Italic" onCommand={runCommand} onMouseDown={saveSelection}><span aria-hidden="true" className="rich-text-italic">I</span></FormatButton>
                <FormatButton command="underline" label="Underline" onCommand={runCommand} onMouseDown={saveSelection}><span aria-hidden="true" className="underline">U</span></FormatButton>
                {compact === 'description' && (
                    <>
                        <span aria-hidden="true" className="mx-1 h-5 border-l border-slate-200" />
                        <FormatButton command="insertOrderedList" label="Numbered list" onCommand={runCommand} onMouseDown={saveSelection}>1.</FormatButton>
                        <FormatButton command="insertUnorderedList" label="Bullet list" onCommand={runCommand} onMouseDown={saveSelection}>•</FormatButton>
                    </>
                )}
                {!compact && (
                    <>
                        <span aria-hidden="true" className="mx-1 h-5 border-l border-slate-200" />
                        <button
                            type="button"
                            onMouseDown={(event) => {
                                saveSelection();
                                event.preventDefault();
                            }}
                            onClick={() => {
                                setEquationError('');
                                setEquationOpen(true);
                            }}
                            className="rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            Equation
                        </button>
                    </>
                )}
            </div>
            {equationOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setEquationOpen(false);
                }}>
                    <section role="dialog" aria-modal="true" aria-labelledby={`${id}-equation-title`} className="w-full max-w-xl rounded-xl bg-white p-5 shadow-xl">
                        <h2 id={`${id}-equation-title`} className="text-lg font-semibold text-slate-900">Insert equation</h2>
                        <p className="mt-1 text-sm text-slate-600">Enter an equation using the on-screen math keyboard.</p>
                        <div ref={mathfieldHost} className="mt-4" />
                        {equationError && <p className="mt-2 text-sm text-red-700" role="alert">{equationError}</p>}
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setEquationOpen(false)} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Cancel</button>
                            <button type="button" onClick={insertEquation} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">Insert equation</button>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}
