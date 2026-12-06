'use client';

import { createContext, useContext } from 'react';

interface LocaleContextValue {
    t: (message: string) => string;
}

const LocaleContext = createContext<LocaleContextValue>({
    t: (message) => message,
});

export function useLocale(): LocaleContextValue {
    return useContext(LocaleContext);
}
