'use client';

// PDF requests use the same-origin Laravel proxy so authenticated PDFs avoid cross-origin fetches.
import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';

import { useLocale } from '@/components/LocaleContext';

export interface PdfReviewRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface PdfReviewAnnotation {
    page: number;
    selectedText: string;
    color: HighlightColor;
    rects: PdfReviewRect[];
}

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

interface PdfReviewViewerProps {
    url: string;
    annotations: PdfReviewAnnotation[];
    onTextSelected: (selection: PdfReviewAnnotation) => void;
    onRemoveAnnotation: (index: number) => void;
    onUndo: () => void;
    mode?: 'review' | 'preview';
}

const highlightColors: { name: HighlightColor; label: string; value: string }[] = [
    { name: 'yellow', label: 'Yellow', value: '#facc15' },
    { name: 'green', label: 'Green', value: '#4ade80' },
    { name: 'blue', label: 'Blue', value: '#60a5fa' },
    { name: 'pink', label: 'Pink', value: '#f472b6' },
];

function PdfPage({
    document,
    pageNumber,
    annotations,
    highlightEnabled,
    eraseEnabled,
    highlightColor,
    onTextSelected,
    onRemoveAnnotation,
}: {
    document: PDFDocumentProxy;
    pageNumber: number;
    annotations: PdfReviewAnnotation[];
    highlightEnabled: boolean;
    eraseEnabled: boolean;
    highlightColor: HighlightColor;
    onTextSelected: PdfReviewViewerProps['onTextSelected'];
    onRemoveAnnotation: PdfReviewViewerProps['onRemoveAnnotation'];
}) {
    const { t } = useLocale();
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const textLayerRef = useRef<HTMLDivElement>(null);
    const [viewport, setViewport] = useState<PageViewport | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        let renderTask: ReturnType<PDFPageProxy['render']> | undefined;
        let textLayer: import('pdfjs-dist').TextLayer | undefined;
        let page: PDFPageProxy | undefined;

        const renderPage = async () => {
            try {
                page = await document.getPage(pageNumber);
                if (cancelled) return;
                const nextViewport = page.getViewport({ scale: 1.25 });
                const canvas = canvasRef.current;
                const textLayerContainer = textLayerRef.current;
                const context = canvas?.getContext('2d');
                if (!canvas || !context || !textLayerContainer) {
                    throw new Error('The PDF page could not be initialized.');
                }

                setViewport(nextViewport);
                const outputScale = Math.min(window.devicePixelRatio || 1, 2);
                canvas.width = Math.floor(nextViewport.width * outputScale);
                canvas.height = Math.floor(nextViewport.height * outputScale);
                canvas.style.width = `${nextViewport.width}px`;
                canvas.style.height = `${nextViewport.height}px`;
                textLayerContainer.style.width = `${nextViewport.width}px`;
                textLayerContainer.style.height = `${nextViewport.height}px`;
                textLayerContainer.style.setProperty('--total-scale-factor', '1.25');

                renderTask = page.render({
                    canvas,
                    canvasContext: context,
                    viewport: nextViewport,
                    transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
                });
                await renderTask.promise;
                if (cancelled) return;

                const textContent = await page.getTextContent();
                if (cancelled) return;
                const pdfjs = await import('pdfjs-dist/build/pdf.min.mjs');
                const nextTextLayer = new pdfjs.TextLayer({
                    textContentSource: textContent,
                    container: textLayerContainer,
                    viewport: nextViewport,
                });
                textLayer = nextTextLayer;
                await nextTextLayer.render();
            } catch (renderError) {
                if (!cancelled) {
                    setError(renderError instanceof Error ? renderError.message : 'Unable to display this PDF page.');
                }
            }
        };

        void renderPage();

        return () => {
            cancelled = true;
            renderTask?.cancel();
            textLayer?.cancel();
        };
    }, [document, pageNumber]);

    const captureSelection = (event: MouseEvent<HTMLDivElement>) => {
        if (!highlightEnabled) return;
        const target = event.target;
        if (!(target instanceof Element) || !target.closest('.textLayer')) return;

        const pageElement = event.currentTarget;
        const color = highlightColor;

        // The browser may finalize its drag selection after mouseup handlers run.
        window.requestAnimationFrame(() => {
            const selection = window.getSelection();
            const selectedText = selection?.toString().trim();
            const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
            if (
                !selectedText
                || !range
                || !pageElement.contains(range.startContainer)
                || !pageElement.contains(range.endContainer)
            ) {
                return;
            }

            const pageBounds = pageElement.getBoundingClientRect();
            if (pageBounds.width <= 0 || pageBounds.height <= 0) return;
            const rects = Array.from(range.getClientRects())
                .map((rect) => {
                    const left = Math.max(rect.left, pageBounds.left);
                    const top = Math.max(rect.top, pageBounds.top);
                    const right = Math.min(rect.right, pageBounds.right);
                    const bottom = Math.min(rect.bottom, pageBounds.bottom);
                    if (right <= left || bottom <= top) return null;

                    return {
                        x: (left - pageBounds.left) / pageBounds.width,
                        y: (top - pageBounds.top) / pageBounds.height,
                        width: (right - left) / pageBounds.width,
                        height: (bottom - top) / pageBounds.height,
                    };
                })
                .filter((rect): rect is PdfReviewRect => rect !== null);

            if (rects.length) onTextSelected({ page: pageNumber, selectedText, rects, color });
        });
    };

    return (
        <div
            className="eqms-pdf-review-page relative mx-auto mb-5 overflow-hidden bg-white shadow-md"
            style={viewport ? { width: viewport.width, height: viewport.height } : undefined}
            onMouseUp={captureSelection}
            data-page-number={pageNumber}
        >
            <canvas ref={canvasRef} className="block" aria-label={`${t('PDF page')} ${pageNumber}`} />
            <div className={`pointer-events-none absolute inset-0 ${eraseEnabled ? 'z-20' : 'z-0'}`}>
                {annotations.flatMap((annotation, annotationIndex) => annotation.page === pageNumber
                    ? annotation.rects.map((rect, rectIndex) => (
                        <span
                            key={`${annotationIndex}-${rectIndex}`}
                            role={eraseEnabled ? 'button' : undefined}
                            tabIndex={eraseEnabled ? 0 : undefined}
                            aria-label={eraseEnabled ? `${t('Remove highlight')}: ${annotation.selectedText}` : undefined}
                            title={eraseEnabled ? t('Click to remove this highlight') : undefined}
                            className={`absolute ${eraseEnabled ? 'pointer-events-auto cursor-pointer' : ''}`}
                            onClick={eraseEnabled ? (event) => {
                                event.stopPropagation();
                                onRemoveAnnotation(annotationIndex);
                            } : undefined}
                            onKeyDown={eraseEnabled ? (event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    onRemoveAnnotation(annotationIndex);
                                }
                            } : undefined}
                            style={{
                                left: `${rect.x * 100}%`,
                                top: `${rect.y * 100}%`,
                                width: `${rect.width * 100}%`,
                                height: `${rect.height * 100}%`,
                                backgroundColor: `${highlightColors.find((color) => color.name === annotation.color)?.value ?? highlightColors[0].value}40`,
                            }}
                        />
                    ))
                    : [])}
            </div>
            <div ref={textLayerRef} className="textLayer eqms-pdf-review-text-layer z-10" />
            {error && <p className="absolute inset-x-2 bottom-2 rounded bg-danger-bg p-2 text-sm text-danger">{t(error)}</p>}
        </div>
    );
}

export function PdfReviewViewer({
    url,
    annotations,
    onTextSelected,
    onRemoveAnnotation,
    onUndo,
    mode = 'review',
}: PdfReviewViewerProps) {
    const { t } = useLocale();
    const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [highlightEnabled, setHighlightEnabled] = useState(false);
    const [eraseEnabled, setEraseEnabled] = useState(false);
    const [highlightColor, setHighlightColor] = useState<HighlightColor>('yellow');

    useEffect(() => {
        let cancelled = false;
        let loadingTask: import('pdfjs-dist').PDFDocumentLoadingTask | undefined;

        const loadDocument = async () => {
            try {
                const pdfjs = await import('pdfjs-dist/build/pdf.min.mjs');
                pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
                const nextLoadingTask = pdfjs.getDocument({
                    url,
                    withCredentials: true,
                    isEvalSupported: false,
                });
                loadingTask = nextLoadingTask;
                const loadedDocument = await nextLoadingTask.promise;
                if (!cancelled) setDocument(loadedDocument);
            } catch (loadError) {
                if (!cancelled) {
                    setError(loadError instanceof Error ? loadError.message : 'Unable to load the examination PDF.');
                }
            }
        };

        setDocument(null);
        setError(null);
        void loadDocument();

        return () => {
            cancelled = true;
            void loadingTask?.destroy();
        };
    }, [url]);

    if (error) {
        return <p role="alert" className="rounded-lg border border-danger bg-danger-bg p-4 text-sm text-danger">{t(error)}</p>;
    }

    if (!document) {
        return <p className="rounded-lg border border-border bg-background p-4 text-sm text-muted-text">{t('Loading examination PDF…')}</p>;
    }

    return (
        <div className="max-h-[75vh] overflow-auto rounded-lg border border-border bg-slate-200 p-3">
            {mode === 'review' && (
                <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center justify-start gap-1 rounded-lg border border-border bg-white/95 p-2 shadow-sm backdrop-blur">
                <button
                    type="button"
                    aria-label={t('Highlight tool')}
                    aria-pressed={highlightEnabled}
                    onClick={() => {
                        setHighlightEnabled((enabled) => !enabled);
                        setEraseEnabled(false);
                    }}
                    title={t(highlightEnabled ? 'Highlighting on' : 'Highlight')}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors ${highlightEnabled ? 'bg-primary text-white' : 'bg-background text-ink hover:bg-primary-tint'}`}
                >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                        <path d="m14 4 6 6M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20Z" />
                        <path d="M12 6 18 12M3 22h18" />
                    </svg>
                </button>
                <button
                    type="button"
                    aria-label={t('Eraser tool')}
                    aria-pressed={eraseEnabled}
                    onClick={() => {
                        setEraseEnabled((enabled) => !enabled);
                        setHighlightEnabled(false);
                    }}
                    title={t(eraseEnabled ? 'Click a highlight to erase' : 'Eraser')}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors ${eraseEnabled ? 'bg-primary text-white' : 'bg-background text-ink hover:bg-primary-tint'}`}
                >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                        <path d="m3 15 8-8a2 2 0 0 1 3 0l6 6a2 2 0 0 1 0 3l-3 3H8l-5-4Z" />
                        <path d="m9 9 8 8M3 21h18" />
                    </svg>
                </button>
                <button
                    type="button"
                    aria-label={t('Undo highlight')}
                    onClick={onUndo}
                    disabled={annotations.length === 0}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-background text-ink transition-colors hover:bg-primary-tint disabled:cursor-not-allowed disabled:opacity-50"
                    title={t('Undo last highlight')}
                >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                        <path d="M9 14 4 9l5-5" />
                        <path d="M4 9h9a6 6 0 0 1 0 12h-2" />
                    </svg>
                </button>
                <div className="ml-1 flex items-center gap-1" role="group" aria-label={t('Highlight color')}>
                    {highlightColors.map((color) => (
                        <button
                            key={color.name}
                            type="button"
                            aria-label={t(`${color.label} highlight`)}
                            aria-pressed={highlightColor === color.name}
                            title={t(`${color.label} highlight`)}
                            onClick={() => setHighlightColor(color.name)}
                            className={`h-7 w-7 rounded-full border-2 ${highlightColor === color.name ? 'border-navy ring-2 ring-primary ring-offset-1' : 'border-border'}`}
                            style={{ backgroundColor: color.value }}
                        />
                    ))}
                </div>
                {highlightEnabled && <p className="basis-full px-1 text-xs text-muted-text">{t('Select a word or sentence in the PDF to highlight it.')}</p>}
                {eraseEnabled && <p className="basis-full px-1 text-xs text-muted-text">{t('Click a colored highlight in the PDF to remove it.')}</p>}
                </div>
            )}
            {Array.from({ length: document.numPages }, (_, index) => {
                const pageNumber = index + 1;
                return (
                    <PdfPage
                        key={`${document.fingerprints[0]}-${pageNumber}`}
                        pageNumber={pageNumber}
                        document={document}
                        annotations={annotations}
                        highlightEnabled={highlightEnabled}
                        eraseEnabled={eraseEnabled}
                        highlightColor={highlightColor}
                        onTextSelected={onTextSelected}
                        onRemoveAnnotation={onRemoveAnnotation}
                    />
                );
            })}
        </div>
    );
}
