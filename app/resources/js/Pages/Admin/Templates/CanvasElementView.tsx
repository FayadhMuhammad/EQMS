import type { CSSProperties, ReactNode } from 'react';

export const MM_TO_PX = 96 / 25.4;

export type CanvasElement = {
    id: string;
    type: 'text' | 'image' | 'rect' | 'line' | 'boxes';
    x: number;
    y: number;
    w: number;
    h: number;
    locked: boolean;
    hidden: boolean;
    groupId?: string | null;
    content?: string;
    font?: string;
    size?: number;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    color?: string;
    align?: 'left' | 'center' | 'right' | 'justify';
    valign?: 'top' | 'middle' | 'bottom';
    lineHeight?: number;
    assetId?: string;
    strokeWidth?: number;
    strokeColor?: string;
    fill?: string | null;
    orientation?: 'horizontal' | 'vertical';
    count?: number;
    cellW?: number;
    cellH?: number;
    gap?: number;
};

const SAMPLE_VALUES: Record<string, string> = {
    course_code: 'ABC 123',
    course_name: 'Sample Course',
    course_name_upper: 'SAMPLE COURSE',
    exam_type: 'FINAL EXAMINATION',
    semester_name: 'FIRST SEMESTER',
    session: '2025/2026',
    exam_date: '1 JANUARY 2026',
    exam_time: '9:00 AM - 12:00 PM',
    venue: 'EXAMINATION HALL',
    question_count: '6',
    question_count_words: 'SIX',
    page_count: '3',
    page_count_words: 'THREE',
    title: 'Sample Examination',
    page: '1',
    total_pages: '3',
};

const fontFamilies: Record<string, string> = {
    times: '"Times New Roman", Times, serif',
    helvetica: 'Arial, Helvetica, sans-serif',
    palatino: '"Palatino Linotype", Palatino, serif',
    courier: '"Courier New", Courier, monospace',
    lmodern: '"Latin Modern Roman", "Computer Modern", serif',
    'computer-modern': 'serif',
};

function textPreview(content: string): ReactNode[] {
    const tokens = content.split(/(\{[^{}]+\}|\*\*.*?\*\*)/gs);
    const result: ReactNode[] = [];
    tokens.forEach((token, index) => {
        const placeholder = token.match(/^\{([^{}]+)\}$/);
        const bold = token.startsWith('**') && token.endsWith('**') && token.length >= 4;
        const value = placeholder ? SAMPLE_VALUES[placeholder[1]] ?? token : bold ? token.slice(2, -2) : token;
        const contentNode = bold ? <strong key={index}>{value}</strong> : value;
        if (typeof value === 'string' && value.includes('\n')) {
            value.split('\n').forEach((line, lineIndex) => {
                if (lineIndex > 0) result.push(<br key={`${index}-br-${lineIndex}`} />);
                result.push(bold ? <strong key={`${index}-${lineIndex}`}>{line}</strong> : line);
            });
        } else {
            result.push(contentNode);
        }
    });
    return result;
}

export function CanvasElementContent({ element }: { element: CanvasElement }) {
    if (element.type === 'text') {
        const style: CSSProperties = {
            fontFamily: fontFamilies[element.font ?? 'times'],
            fontSize: `${element.size ?? 11}pt`,
            lineHeight: `${element.lineHeight ?? 13.2}pt`,
            fontWeight: element.bold ? 700 : 400,
            fontStyle: element.italic ? 'italic' : 'normal',
            textDecoration: element.underline ? 'underline' : undefined,
            textAlign: element.align,
            color: element.color,
            whiteSpace: 'pre-wrap',
            overflow: 'hidden',
            display: 'flex',
            alignItems: element.valign === 'middle' ? 'center' : element.valign === 'bottom' ? 'flex-end' : 'flex-start',
        };
        return <div className="h-full w-full" style={style}><span className="w-full">{textPreview(element.content ?? '')}</span></div>;
    }

    if (element.type === 'image') {
        return <img src={`/api/laravel/admin/templates/assets/${encodeURIComponent(element.assetId ?? '')}`} alt="" draggable={false} loading="lazy" className="h-full w-full object-contain" />;
    }

    if (element.type === 'rect') {
        return <div className="h-full w-full" style={{ border: `${element.strokeWidth ?? 1}pt solid ${element.strokeColor ?? '#000000'}`, backgroundColor: element.fill ?? 'transparent' }} />;
    }

    if (element.type === 'line') {
        return (
            <div style={{
                position: 'absolute',
                left: element.orientation === 'vertical' ? '50%' : 0,
                top: element.orientation === 'vertical' ? 0 : '50%',
                width: element.orientation === 'vertical' ? 0 : '100%',
                height: element.orientation === 'vertical' ? '100%' : 0,
                borderTop: element.orientation === 'vertical' ? undefined : `${element.strokeWidth ?? 1}pt solid ${element.strokeColor ?? '#000000'}`,
                borderLeft: element.orientation === 'vertical' ? `${element.strokeWidth ?? 1}pt solid ${element.strokeColor ?? '#000000'}` : undefined,
            }} />
        );
    }

    const gap = element.gap ?? 0;
    const strokeWidth = `${element.strokeWidth ?? 0.5}pt`;
    return (
        <div className="flex h-full w-full" style={{ gap: gap * MM_TO_PX }}>
            {Array.from({ length: element.count ?? 6 }).map((_, index) => (
                <span key={index} className="h-full border border-border" style={{
                    width: `${element.cellW ?? 8}mm`,
                    flex: `0 0 ${element.cellW ?? 8}mm`,
                    borderWidth: strokeWidth,
                    borderLeftWidth: index === 0 || gap > 0 ? strokeWidth : 0,
                }} />
            ))}
        </div>
    );
}
