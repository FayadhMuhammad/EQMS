const coverPath =
    'M4 12V43C15 41 24 43 32 50C40 43 49 41 60 43V12H56V39C47 38 39 41 32 47C25 41 17 38 8 39V12Z';
const orbitPath =
    'M32 50C24 43 15 41 4 43V12H8V8C17 8 25 11 32 16C39 11 47 8 56 8V12H60V43C49 41 40 43 32 50Z';

interface EqmsMarkProps {
    className?: string;
    idPrefix: string;
}

export function EqmsMark({ className, idPrefix }: EqmsMarkProps) {
    const gradientId = `eqms-mark-${idPrefix}`;

    return (
        <svg
            aria-hidden="true"
            className={`eqms-mark${className ? ` ${className}` : ''}`}
            viewBox="0 0 64 64"
            fill="none"
        >
            <defs>
                <linearGradient id={`${gradientId}-cover`} x1="5" y1="8" x2="59" y2="50" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#152f78" />
                    <stop offset="0.55" stopColor="#2455b7" />
                    <stop offset="1" stopColor="#293c9a" />
                </linearGradient>
                <linearGradient id={`${gradientId}-left`} x1="9" y1="8" x2="32" y2="47" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#a8f3ff" />
                    <stop offset="0.46" stopColor="#57c9ff" />
                    <stop offset="1" stopColor="#3977ef" />
                </linearGradient>
                <linearGradient id={`${gradientId}-right`} x1="55" y1="8" x2="32" y2="47" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#d1f6ff" />
                    <stop offset="0.48" stopColor="#77baff" />
                    <stop offset="1" stopColor="#5662e8" />
                </linearGradient>
                <linearGradient id={`${gradientId}-spine`} x1="31" y1="14" x2="33" y2="50" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#e9fdff" />
                    <stop offset="0.5" stopColor="#8cecff" />
                    <stop offset="1" stopColor="#d7f8ff" />
                </linearGradient>
                <linearGradient id={`${gradientId}-orbit`} x1="6" y1="9" x2="58" y2="46" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#c5fbff" />
                    <stop offset="0.5" stopColor="#64d5ff" />
                    <stop offset="1" stopColor="#9294ff" />
                </linearGradient>
                <linearGradient id={`${gradientId}-page`} x1="32" y1="10" x2="56" y2="40" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#e9fcff" stopOpacity="0.88" />
                    <stop offset="0.52" stopColor="#80d7ff" stopOpacity="0.9" />
                    <stop offset="1" stopColor="#8197ff" stopOpacity="0.86" />
                </linearGradient>
            </defs>
            <path d={coverPath} fill={`url(#${gradientId}-cover)`} />
            <path d="M8 8C17 8 25 11 32 16V47C25 41 17 38 8 39Z" fill={`url(#${gradientId}-left)`} />
            <path d="M56 8C47 8 39 11 32 16V47C39 41 47 38 56 39Z" fill={`url(#${gradientId}-right)`} />
            <path
                className="eqms-mark-page-turn"
                d="M56 8C47 8 39 11 32 16V47C39 41 47 38 56 39Z"
                fill={`url(#${gradientId}-page)`}
                stroke="#e9fcff"
                strokeOpacity="0.72"
                strokeWidth="0.7"
                strokeLinejoin="round"
            />
            <path
                d="M8 8V39C17 38 25 41 32 47M56 8V39C47 38 39 41 32 47"
                stroke="#ffffff"
                strokeWidth="1.5"
                strokeOpacity="0.78"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path d="M31 15L32 14L33 15V50L32 49.5L31 50Z" fill={`url(#${gradientId}-spine)`} />
            <path
                className="eqms-mark-ray-glow"
                pathLength="300"
                d={orbitPath}
                stroke={`url(#${gradientId}-orbit)`}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                className="eqms-mark-ray-core"
                pathLength="300"
                d={orbitPath}
                stroke={`url(#${gradientId}-orbit)`}
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}
