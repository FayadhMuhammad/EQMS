'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ComponentProps,
    type FormEvent,
} from 'react';

export type InertiaPageData = {
    component: string;
    props: Record<string, unknown>;
    url: string;
    version: string | null;
};

const PageContext = createContext<InertiaPageData | null>(null);
const pageUpdateEvent = 'eqms:inertia-page-update';

export function InertiaPageProvider({
    page,
    children,
}: {
    page: InertiaPageData;
    children: React.ReactNode;
}) {
    const [currentPage, setCurrentPage] = useState(page);

    useEffect(() => {
        const updatePage = (event: Event) => {
            const nextPage = (event as CustomEvent<InertiaPageData>).detail;
            if (nextPage?.component && nextPage.props) setCurrentPage(nextPage);
        };

        window.addEventListener(pageUpdateEvent, updatePage);
        return () => window.removeEventListener(pageUpdateEvent, updatePage);
    }, []);

    return <PageContext.Provider value={currentPage}>{children}</PageContext.Provider>;
}

export function usePage<TProps extends Record<string, unknown> = Record<string, unknown>>() {
    const page = useContext(PageContext);
    if (!page) throw new Error('usePage must be used within the Next.js Inertia compatibility provider.');
    return { ...page, props: page.props as TProps };
}

type InertiaLinkProps = Omit<ComponentProps<typeof Link>, 'href'> & {
    href: string;
    preserveScroll?: boolean;
    preserveState?: boolean;
};

export function InertiaLink(props: InertiaLinkProps) {
    const { preserveScroll, preserveState: _preserveState, ...linkProps } = props;
    return <Link {...linkProps} scroll={preserveScroll ? false : linkProps.scroll} />;
}

export { InertiaLink as Link };

type VisitOptions = {
    onStart?: () => void;
    onSuccess?: (page?: InertiaPageData) => void;
    onError?: (errors: Record<string, string>) => void;
    onFinish?: () => void;
};

type RouterOptions = VisitOptions & {
    only?: string[];
    preserveState?: boolean;
    preserveScroll?: boolean;
    replace?: boolean;
};

type FormDataState = object;

function containsFile(value: unknown): boolean {
    if (typeof Blob !== 'undefined' && value instanceof Blob) return true;
    if (Array.isArray(value)) return value.some(containsFile);
    if (value && typeof value === 'object') return Object.values(value).some(containsFile);
    return false;
}

function appendFormValue(formData: FormData, key: string, value: unknown): void {
    if (value === null || value === undefined) return;
    if (typeof Blob !== 'undefined' && value instanceof Blob) {
        formData.append(key, value);
        return;
    }
    if (Array.isArray(value)) {
        value.forEach((item, index) => appendFormValue(formData, `${key}[${index}]`, item));
        return;
    }
    if (typeof value === 'object') {
        Object.entries(value).forEach(([name, item]) => appendFormValue(formData, `${key}[${name}]`, item));
        return;
    }
    formData.append(key, String(value));
}

function toQueryString(data: FormDataState): string {
    const query = new URLSearchParams();
    Object.entries(data).forEach(([key, value]) => {
        if (value === null || value === undefined || value === '') return;
        if (Array.isArray(value)) {
            value.forEach((item) => query.append(`${key}[]`, String(item)));
        } else {
            query.set(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
        }
    });
    return query.toString();
}

type LaravelBootstrap = {
    token: string;
    version: string | null;
};

async function readJson<T>(response: Response, context: string): Promise<T> {
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
        throw new Error(
            `Expected a JSON response while ${context}, but received ${contentType || 'an unknown content type'} (HTTP ${response.status}).`,
        );
    }

    try {
        return await response.json() as T;
    } catch (error) {
        throw new Error(`The server returned invalid JSON while ${context}.`, { cause: error });
    }
}

async function getLaravelBootstrap(): Promise<LaravelBootstrap> {
    const response = await fetch('/api/laravel/csrf-token', {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
    });
    if (!response.ok) throw new Error('Could not initialize a secure Laravel session.');
    const body = await readJson<Partial<LaravelBootstrap>>(response, 'initializing the Laravel session');
    if (typeof body.token !== 'string' || !body.token) throw new Error('Laravel did not provide a CSRF token.');
    if (body.version !== null && typeof body.version !== 'string') throw new Error('Laravel provided an invalid Inertia version.');
    return { token: body.token, version: body.version };
}

async function visit(
    method: string,
    url: string,
    data: FormDataState = {},
    options: RouterOptions = {},
): Promise<void> {
    const scrollPosition = options.preserveScroll && typeof window !== 'undefined'
        ? { x: window.scrollX, y: window.scrollY }
        : null;
    options.onStart?.();
    try {
        const headers: Record<string, string> = { Accept: 'application/json' };
        const request: RequestInit = { method, headers, cache: 'no-store' };
        const bootstrap = await getLaravelBootstrap();
        if (method === 'GET') {
            const query = toQueryString(data);
            if (query) url = `${url}${url.includes('?') ? '&' : '?'}${query}`;
            headers['X-Inertia'] = 'true';
            headers['X-Inertia-Version'] = bootstrap.version ?? '';
        } else {
            headers['X-CSRF-TOKEN'] = bootstrap.token;
            if (containsFile(data)) {
                const formData = new FormData();
                Object.entries(data).forEach(([key, value]) => appendFormValue(formData, key, value));
                request.body = formData;
            } else {
                headers['Content-Type'] = 'application/json';
                request.body = JSON.stringify(data);
            }
        }

        const response = await fetch(`/api/laravel${url}`, request);
        const body = await readJson<{
            redirectTo?: string | null;
            component?: string;
            props?: Record<string, unknown>;
            url?: string;
            version?: string | null;
            message?: string;
            errors?: Record<string, string[]>;
        }>(response, `submitting ${method} ${url}`);
        if (!response.ok) {
            const errors = Object.fromEntries(
                Object.entries(body.errors ?? {}).map(([key, messages]) => [
                    key,
                    Array.isArray(messages) ? messages[0] ?? 'Invalid value.' : String(messages),
                ]),
            );
            const firstFieldError = Object.values(errors)[0];
            const message = body.message ?? firstFieldError;
            if (message) {
                window.dispatchEvent(new CustomEvent('eqms:request-error', { detail: message }));
            }
            if (Object.keys(errors).length === 0 && message) errors.form = message;
            options.onError?.(errors);
            return;
        }
        options.onSuccess?.();
        if (body.redirectTo) {
            window.location.assign(body.redirectTo);
        } else if (method === 'GET') {
            if (options.preserveState && body.component && body.props && body.url) {
                window.dispatchEvent(new CustomEvent(pageUpdateEvent, {
                    detail: {
                        component: body.component,
                        props: body.props,
                        url: body.url,
                        version: body.version ?? null,
                    } satisfies InertiaPageData,
                }));
                window.history[options.replace ? 'replaceState' : 'pushState']({}, '', url);
                if (scrollPosition) window.requestAnimationFrame(() => window.scrollTo(scrollPosition.x, scrollPosition.y));
            } else {
                window.location.assign(url);
            }
        } else if (!options.preserveState) {
            window.location.reload();
        }
    } catch (error) {
        console.error('Laravel form request failed.', error);
        const message = error instanceof Error ? error.message : 'The request could not be completed.';
        window.dispatchEvent(new CustomEvent('eqms:request-error', { detail: message }));
        options.onError?.({ form: message });
    } finally {
        options.onFinish?.();
    }
}

export const router = {
    get: (url: string, data: FormDataState = {}, options: RouterOptions = {}) => visit('GET', url, data, options),
    post: (url: string, data: FormDataState = {}, options: RouterOptions = {}) => visit('POST', url, data, options),
    put: (url: string, data: FormDataState = {}, options: RouterOptions = {}) => visit('PUT', url, data, options),
    patch: (url: string, data: FormDataState = {}, options: RouterOptions = {}) => visit('PATCH', url, data, options),
    delete: (url: string, options: RouterOptions = {}) => visit('DELETE', url, {}, options),
    reload: () => window.location.reload(),
};

export function useForm<T extends FormDataState>(initialData: T) {
    const [data, setDataState] = useState<T>(initialData);
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const transformer = useRef<(data: T) => FormDataState>((formData) => formData);
    const initialDataRef = useRef(initialData);

    const setData = useCallback((
        keyOrData: keyof T | T | ((current: T) => T),
        value?: T[keyof T],
    ) => {
        setDataState((current) => {
            if (typeof keyOrData === 'function') return keyOrData(current);
            if (typeof keyOrData === 'object') return { ...current, ...keyOrData };
            return { ...current, [keyOrData]: value };
        });
    }, []);

    const reset = useCallback((...keys: (keyof T)[]) => {
        setDataState((current) => {
            if (keys.length === 0) return initialDataRef.current;
            const next = { ...current };
            keys.forEach((key) => { next[key] = initialDataRef.current[key]; });
            return next;
        });
    }, []);

    const transform = useCallback((callback: (data: T) => FormDataState) => {
        transformer.current = callback;
    }, []);

    const submit = useCallback((method: string, url: string, options: RouterOptions = {}) => {
        void visit(method, url, transformer.current(data), {
            ...options,
            onStart: () => {
                setProcessing(true);
                setErrors({});
                options.onStart?.();
            },
            onError: (nextErrors) => {
                setErrors(nextErrors);
                options.onError?.(nextErrors);
            },
            onFinish: () => {
                setProcessing(false);
                options.onFinish?.();
            },
        });
    }, [data]);

    return useMemo(() => ({
        data,
        setData,
        processing,
        errors,
        reset,
        transform,
        clearErrors: (...keys: (keyof T)[]) => {
            if (keys.length === 0) setErrors({});
            else setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key as keyof T))));
        },
        setError: (key: string, message: string) => setErrors((current) => ({ ...current, [key]: message })),
        get: (url: string, options?: RouterOptions) => submit('GET', url, options),
        post: (url: string, options?: RouterOptions) => submit('POST', url, options),
        put: (url: string, options?: RouterOptions) => submit('PUT', url, options),
        patch: (url: string, options?: RouterOptions) => submit('PATCH', url, options),
        delete: (url: string, options?: RouterOptions) => submit('DELETE', url, options),
    }), [data, setData, processing, errors, reset, transform, submit]);
}

export function useInertiaPageUrl() {
    const pathname = usePathname();
    const search = useSearchParams();
    return `${pathname}${search.size ? `?${search.toString()}` : ''}`;
}
