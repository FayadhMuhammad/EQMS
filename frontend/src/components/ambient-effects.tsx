'use client';

import { useEffect } from 'react';

export function AmbientEffects() {
    useEffect(() => {
        const pointerQuery = window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
        const root = document.documentElement;
        let animationFrame: number | undefined;
        let pointerX = 0;
        let pointerY = 0;
        let bodyZoom = 1;

        const updateBodyZoom = () => {
            const zoom = Number.parseFloat(window.getComputedStyle(document.body).getPropertyValue('zoom'));
            bodyZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
        };
        const clearPointer = () => {
            if (animationFrame !== undefined) {
                window.cancelAnimationFrame(animationFrame);
                animationFrame = undefined;
            }
            root.style.removeProperty('--eqms-pointer-x');
            root.style.removeProperty('--eqms-pointer-y');
        };
        const updatePointerPosition = (event: globalThis.PointerEvent) => {
            if (event.pointerType === 'touch') return;

            pointerX = event.clientX / bodyZoom;
            pointerY = event.clientY / bodyZoom;
            if (animationFrame !== undefined) return;

            animationFrame = window.requestAnimationFrame(() => {
                root.style.setProperty('--eqms-pointer-x', `${pointerX}px`);
                root.style.setProperty('--eqms-pointer-y', `${pointerY}px`);
                animationFrame = undefined;
            });
        };
        const syncPointerTracking = () => {
            window.removeEventListener('pointermove', updatePointerPosition);
            clearPointer();
            updateBodyZoom();

            if (pointerQuery.matches) {
                window.addEventListener('pointermove', updatePointerPosition, { passive: true });
            }
        };

        syncPointerTracking();
        pointerQuery.addEventListener('change', syncPointerTracking);
        window.addEventListener('resize', updateBodyZoom, { passive: true });

        return () => {
            pointerQuery.removeEventListener('change', syncPointerTracking);
            window.removeEventListener('resize', updateBodyZoom);
            window.removeEventListener('pointermove', updatePointerPosition);
            clearPointer();
        };
    }, []);

    return null;
}
