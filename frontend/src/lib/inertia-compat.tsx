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
    type FocusEvent as ReactFocusEvent,
    type FormEvent,
    type MouseEvent,
    type PointerEvent as ReactPointerEvent,
} from 'react';

export type InertiaPageData = {
    component: string;
    props: Record<string, unknown>;
    url: string;
    version: string | null;
};

const PageContext = createContext<InertiaPageData | null>(null);
const pageUpdateEvent = 'eqms:inertia-page-update';
let activePageVersion: string | null | undefined;

export function InertiaPageProvider({
    page,
    children,
}: {
    page: InertiaPageData;
    children: React.ReactNode;
}) {
    const [currentPage, setCurrentPage] = useState(page);
    const currentPageRef = useRef(page);

    useEffect(() => {
        activePageVersion = page.version;
        cacheInertiaPage(page);
        const updatePage = (event: Event) => {
            const nextPage = (event as CustomEvent<InertiaPageData>).detail;
            if (nextPage?.component && nextPage.props) {
                currentPageRef.current = nextPage;
                activePageVersion = nextPage.version;
                cacheInertiaPage(nextPage);
                setCurrentPage(nextPage);
            }
        };
        const restorePage = () => {
            const activePageUrl = new URL(currentPageRef.current.url, window.location.origin);
            if (
                activePageUrl.pathname === window.location.pathname
                && activePageUrl.search === window.location.search
            ) return;

            void visit(
                'GET',
                `${window.location.pathname}${window.location.search}`,
                {},
                {
                    preserveState: true,
                    replace: true,
                    version: currentPageRef.current.version,
                    updateHistory: false,
                    scrollToTop: false,
                },
            );
        };

        window.addEventListener(pageUpdateEvent, updatePage);
        window.addEventListener('popstate', restorePage);
        return () => {
            window.removeEventListener(pageUpdateEvent, updatePage);
            window.removeEventListener('popstate', restorePage);
        };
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
    const {
        preserveScroll,
        preserveState: _preserveState,
        onClick,
        onFocus,
        onPointerEnter,
        ...linkProps
    } = props;
    const page = useContext(PageContext);
    const prefetchRoute = () => {
        if (!page) return;
        const destination = new URL(linkProps.href, window.location.href);
        if (
            destination.origin !== window.location.origin
            || (destination.pathname === window.location.pathname
                && destination.search === window.location.search)
        ) return;
        prefetchInertiaPage(`${destination.pathname}${destination.search}`, page.version);
    };
    const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (
            event.defaultPrevented
            || !page
            || event.button !== 0
            || event.metaKey
            || event.ctrlKey
            || event.shiftKey
            || event.altKey
            || (linkProps.target && linkProps.target !== '_self')
            || linkProps.download !== undefined
        ) return;

        const destination = new URL(linkProps.href, window.location.href);
        if (destination.origin !== window.location.origin) return;
        const samePage = (
            destination.pathname === window.location.pathname
            && destination.search === window.location.search
        );
        if (samePage && destination.hash) return;
        if (samePage) {
            event.preventDefault();
            return;
        }

        event.preventDefault();
        void visit('GET', `${destination.pathname}${destination.search}${destination.hash}`, {}, {
            preserveScroll: preserveScroll || linkProps.scroll === false,
            preserveState: true,
            replace: linkProps.replace,
            version: page.version,
        });
    };
    const handleFocus = (event: ReactFocusEvent<HTMLAnchorElement>) => {
        onFocus?.(event);
        if (!event.defaultPrevented) prefetchRoute();
    };
    const handlePointerEnter = (event: ReactPointerEvent<HTMLAnchorElement>) => {
        onPointerEnter?.(event);
        if (!event.defaultPrevented && event.pointerType !== 'touch') prefetchRoute();
    };

    return (
        <Link
            {...linkProps}
            prefetch={page ? false : linkProps.prefetch}
            scroll={preserveScroll ? false : linkProps.scroll}
            onClick={handleClick}
            onFocus={handleFocus}
            onPointerEnter={handlePointerEnter}
        />
    );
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
    version?: string | null;
    updateHistory?: boolean;
    scrollToTop?: boolean;
    redirectDepth?: number;
};

type InertiaResponseBody = {
    redirectTo?: string | null;
    component?: string;
    props?: Record<string, unknown>;
    url?: string;
    version?: string | null;
    message?: string;
    errors?: Record<string, string[]>;
};

type InertiaPageRequest = {
    ok: boolean;
    body: InertiaResponseBody;
};

const pageRequestCache = new Map<string, {
    expiresAt: number;
    request: Promise<InertiaPageRequest>;
}>();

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

function pageRequestKey(url: string, version: string | null): string {
    const requestUrl = new URL(url, window.location.href);
    requestUrl.hash = '';
    return `${requestUrl.pathname}${requestUrl.search}\u0000${version ?? ''}`;
}

async function requestInertiaPage(url: string, version: string | null): Promise<InertiaPageRequest> {
    const requestUrl = new URL(url, window.location.href);
    requestUrl.hash = '';
    const response = await fetch(`/api/laravel${requestUrl.pathname}${requestUrl.search}`, {
        headers: {
            Accept: 'application/json',
            'X-Inertia': 'true',
            'X-Inertia-Version': version ?? '',
            'X-EQMS-Next-Page': '1',
        },
        cache: 'no-store',
    });
    const body = await readJson<InertiaResponseBody>(response, `loading ${requestUrl.pathname}`);
    return { ok: response.ok, body };
}

function getInertiaPageRequest(url: string, version: string | null): Promise<InertiaPageRequest> {
    const key = pageRequestKey(url, version);
    const cached = pageRequestCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.request;
    if (cached) pageRequestCache.delete(key);

    const entry = {
        expiresAt: Date.now() + 15_000,
        request: requestInertiaPage(url, version),
    };
    pageRequestCache.set(key, entry);
    void entry.request.then(
        (result) => {
            if (
                !result.ok
                || result.body.redirectTo
                || !result.body.component
                || !result.body.props
            ) {
                if (pageRequestCache.get(key) === entry) pageRequestCache.delete(key);
            }
        },
        () => {
            if (pageRequestCache.get(key) === entry) pageRequestCache.delete(key);
        },
    );
    while (pageRequestCache.size > 12) {
        const oldestKey = pageRequestCache.keys().next().value;
        if (oldestKey === undefined) break;
        pageRequestCache.delete(oldestKey);
    }
    return entry.request;
}

function prefetchInertiaPage(url: string, version: string | null): void {
    void getInertiaPageRequest(url, version);
}

function cacheInertiaPage(page: InertiaPageData): void {
    if (!page.component || !page.props) return;
    const key = pageRequestKey(page.url, page.version);
    pageRequestCache.set(key, {
        expiresAt: Date.now() + 15_000,
        request: Promise.resolve({ ok: true, body: page }),
    });
    while (pageRequestCache.size > 12) {
        const oldestKey = pageRequestCache.keys().next().value;
        if (oldestKey === undefined) break;
        pageRequestCache.delete(oldestKey);
    }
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
    if (method !== 'GET') pageRequestCache.clear();
    options.onStart?.();
    try {
        const headers: Record<string, string> = { Accept: 'application/json' };
        const request: RequestInit = { method, headers, cache: 'no-store' };
        const version = options.version !== undefined
            ? options.version
            : method === 'GET'
                ? activePageVersion
                : undefined;
        const bootstrap = method === 'GET' && version !== undefined
            ? { token: '', version }
            : await getLaravelBootstrap();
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

        const result = method === 'GET'
            ? await getInertiaPageRequest(url, bootstrap.version)
            : await fetch(`/api/laravel${url}`, request).then(async (response) => ({
                ok: response.ok,
                body: await readJson<InertiaResponseBody>(response, `submitting ${method} ${url}`),
            }));
        const body = result.body;
        if (!result.ok) {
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
        if (body.redirectTo || method !== 'GET') {
            const destination = body.redirectTo
                ? new URL(body.redirectTo, window.location.href)
                : new URL(`${window.location.pathname}${window.location.search}`, window.location.href);
            const redirectDepth = options.redirectDepth ?? 0;

            if (destination.origin === window.location.origin && redirectDepth < 5) {
                const destinationPath = `${destination.pathname}${destination.search}${destination.hash}`;
                const currentPath = `${window.location.pathname}${window.location.search}`;

                await visit('GET', destinationPath, {}, {
                    preserveState: true,
                    preserveScroll: options.preserveScroll,
                    replace: redirectDepth > 0 || destinationPath === currentPath,
                    version: bootstrap.version,
                    updateHistory: options.updateHistory,
                    scrollToTop: !options.preserveScroll,
                    redirectDepth: redirectDepth + 1,
                });
            } else {
                window.location.assign(destination.href);
            }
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
                if (options.updateHistory !== false) {
                    window.history[options.replace ? 'replaceState' : 'pushState']({}, '', url);
                }
                if (scrollPosition) window.requestAnimationFrame(() => window.scrollTo(scrollPosition.x, scrollPosition.y));
                else if (options.scrollToTop !== false) window.requestAnimationFrame(() => window.scrollTo(0, 0));
            } else {
                window.location.assign(url);
            }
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
