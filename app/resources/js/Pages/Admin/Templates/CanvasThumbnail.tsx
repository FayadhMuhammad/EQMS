import { CanvasElementContent, MM_TO_PX, type CanvasElement } from '@/Pages/Admin/Templates/CanvasElementView';

export default function CanvasThumbnail({ elements, width = 168 }: { elements: CanvasElement[]; width?: number }) {
    const pageWidth = 210 * MM_TO_PX;
    const pageHeight = 297 * MM_TO_PX;
    const scale = width / pageWidth;
    const visibleElements = elements.filter((element) => !element.hidden);

    return (
        <div
            className="relative shrink-0 overflow-hidden rounded border border-border bg-border shadow-inner"
            style={{ width, height: pageHeight * scale }}
            aria-label="Cover page miniature"
        >
            <div
                className="absolute left-0 top-0 origin-top-left overflow-hidden bg-white"
                style={{ width: pageWidth, height: pageHeight, backgroundColor: '#ffffff', transform: `scale(${scale})` }}
            >
                {visibleElements.map((element) => (
                    <div
                        key={element.id}
                        className="absolute"
                        style={{
                            left: element.x * MM_TO_PX,
                            top: element.y * MM_TO_PX,
                            width: element.w * MM_TO_PX,
                            height: element.h * MM_TO_PX,
                            boxSizing: 'border-box',
                        }}
                    >
                        <CanvasElementContent element={element} />
                    </div>
                ))}
                {visibleElements.length === 0 && (
                    <div
                        className="absolute inset-0 flex items-center justify-center bg-white text-center text-xs text-slate-500"
                        style={{ backgroundColor: '#ffffff' }}
                    >
                        Blank cover
                    </div>
                )}
            </div>
        </div>
    );
}
