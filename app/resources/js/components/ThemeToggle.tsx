'use client';

import { useEffect, useState } from 'react';

export function ThemeToggle({ className = '' }: { className?: string }) {
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const syncTheme = () => setIsDark(document.documentElement.dataset.theme === 'dark');
        syncTheme();
        window.addEventListener('eqms-theme-change', syncTheme);

        return () => window.removeEventListener('eqms-theme-change', syncTheme);
    }, []);

    const toggleTheme = () => {
        const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = nextTheme;
        setIsDark(nextTheme === 'dark');

        try {
            window.localStorage.setItem('eqms-theme', nextTheme);
        } catch (error) {
            console.error('Unable to save the EQMS theme preference.', error);
        }
        window.dispatchEvent(new Event('eqms-theme-change'));
    };

    return (
        <button
            type="button"
            className={`eqms-theme-toggle${className ? ` ${className}` : ''}`}
            onClick={toggleTheme}
            aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
            title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
        >
            {isDark ? (
                <svg className="eqms-theme-icon-sun" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
                </svg>
            ) : (
                <svg className="eqms-theme-icon-moon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.5 8.5 0 1 0 20.5 15.2Z" />
                </svg>
            )}
        </button>
    );
}
