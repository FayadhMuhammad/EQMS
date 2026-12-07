import 'server-only';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

export interface InertiaPage<TProps extends Record<string, unknown> = Record<string, unknown>> {
    component: string;
    props: TProps;
    url: string;
    version: string | null;
}

export function laravelUrl(path: string): URL {
    const backend = process.env.LARAVEL_BACKEND_URL ?? 'http://127.0.0.1:8000';
    return new URL(path, backend);
}

async function readJson<T>(response: Response, context: string): Promise<T> {
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
        throw new Error(
            `Expected a JSON response from Laravel while ${context}, but received ${contentType || 'an unknown content type'} (HTTP ${response.status}).`,
        );
    }

    try {
        return await response.json() as T;
    } catch (error) {
        throw new Error(`Laravel returned invalid JSON while ${context}.`, { cause: error });
    }
}

export async function getLaravelPage(path: string): Promise<InertiaPage> {
    const requestHeaders = await headers();
    const cookie = requestHeaders.get('cookie');
    const bootstrap = await fetch(laravelUrl('/csrf-token?preserve_flash=1'), {
        headers: {
            Accept: 'application/json',
            ...(cookie ? { Cookie: cookie } : {}),
        },
        cache: 'no-store',
    });
    if (!bootstrap.ok) {
        throw new Error(`Laravel returned ${bootstrap.status} while initializing the page request.`);
    }
    const { version } = await readJson<{ version: string | null }>(bootstrap, 'initializing the page request');
    const response = await fetch(laravelUrl(path), {
        headers: {
            Accept: 'text/html, application/xhtml+xml',
            'X-Inertia': 'true',
            'X-Inertia-Version': version ?? '',
            'X-Requested-With': 'XMLHttpRequest',
            ...(cookie ? { Cookie: cookie } : {}),
        },
        cache: 'no-store',
        redirect: 'manual',
    });

    if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (location) {
            const destination = new URL(location, laravelUrl(path));
            redirect(`${destination.pathname}${destination.search}`);
        }
    }

    if (!response.ok) {
        throw new Error(`Laravel returned ${response.status} while loading ${path}.`);
    }

    const payload = await readJson<InertiaPage | { message?: string }>(response, `loading ${path}`);
    if (path.startsWith('/moderator/dashboard') && 'message' in payload && typeof payload.message === 'string') {
        return {
            component: 'Moderator/Dashboard',
            props: { message: payload.message },
            url: path,
            version,
        };
    }

    const page = payload as InertiaPage;
    if (!page || typeof page.component !== 'string' || !page.props) {
        throw new Error(`Laravel returned an invalid Inertia page payload for ${path}.`);
    }
    return page;
}
