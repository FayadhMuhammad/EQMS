interface EqmsMarkProps {
    className?: string;
}

export function EqmsMark({ className }: EqmsMarkProps) {
    return (
        <svg
            aria-hidden="true"
            className={`eqms-mark${className ? ` ${className}` : ''}`}
            viewBox="0 0 64 64"
            fill="none"
        >
            <path d="M32 16C25 11 15 10 9 15V47C17 44 25 45 32 52C39 45 47 44 55 47V15C49 10 39 11 32 16Z" fill="#2384e8" />
            <path d="M32 16C25 11 15 10 9 15V47C17 44 25 45 32 52C39 45 47 44 55 47V15C49 10 39 11 32 16Z" stroke="#67cfff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path
                className="eqms-mark-outline-glow"
                pathLength="300"
                d="M32 16C25 11 15 10 9 15V47C17 44 25 45 32 52C39 45 47 44 55 47V15C49 10 39 11 32 16Z"
                stroke="#67cfff"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path d="M32 16v36" stroke="#67cfff" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M14 24c5-2 10-1 14 2M14 33c5-2 10-1 14 2M36 26c5-2 9-1 13 1M36 35c5-2 9-1 13 1" stroke="#ffd24a" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
    );
}
