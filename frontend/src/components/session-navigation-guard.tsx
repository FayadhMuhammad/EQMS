'use client';

import { useEffect } from 'react';

export function SessionNavigationGuard() {
    useEffect(() => {
        if (process.env.NODE_ENV === 'development' && window.location.hostname === 'localhost') {
            const canonicalUrl = new URL(window.location.href);
            canonicalUrl.hostname = '127.0.0.1';
            window.location.replace(canonicalUrl.toString());
            return;
        }

        const reloadRestoredPage = (event: PageTransitionEvent) => {
            if (event.persisted) window.location.reload();
        };
        window.addEventListener('pageshow', reloadRestoredPage);
        return () => window.removeEventListener('pageshow', reloadRestoredPage);
    }, []);

    return null;
}
