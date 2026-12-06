import DOMPurify from 'dompurify';
import { useEffect, useState } from 'react';

export function SafeQuestionHtml({ html, className = '' }: { html: string; className?: string }) {
    const [safeHtml, setSafeHtml] = useState('');

    useEffect(() => {
        setSafeHtml(DOMPurify.sanitize(html, {
            USE_PROFILES: { html: true, mathMl: true, svg: true },
        }));
    }, [html]);

    return (
        <div
            className={`question-html max-w-none [&_img]:max-w-full [&_table]:max-w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:border [&_th]:border-border [&_th]:p-2 ${className}`}
            dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
    );
}
