const coverPath =
    'M4 12V43C15 41 24 43 32 50C40 43 49 41 60 43V12H56V39C47 38 39 41 32 47C25 41 17 38 8 39V12Z';
const orbitPath =
    'M32 50C24 43 15 41 4 43V12H8V8C17 8 25 11 32 16C39 11 47 8 56 8V12H60V43C49 41 40 43 32 50Z';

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
            <path d={coverPath} fill="#0b2b4f" />
            <path d="M8 8C17 8 25 11 32 16V47C25 41 17 38 8 39Z" fill="#0b2b4f" />
            <path d="M56 8C47 8 39 11 32 16V47C39 41 47 38 56 39Z" fill="#0b2b4f" />
            <path
                d="M8 8V39C17 38 25 41 32 47M56 8V39C47 38 39 41 32 47"
                stroke="#ffffff"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path d="M31 15L32 14L33 15V50L32 49.5L31 50Z" fill="#d6b742" />
            <path
                className="eqms-mark-ray-glow"
                pathLength="300"
                d={orbitPath}
                stroke="#d6b742"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                className="eqms-mark-ray-core"
                pathLength="300"
                d={orbitPath}
                stroke="#d6b742"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}
