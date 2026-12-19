import { NextRequest, NextResponse } from 'next/server';
import { laravelUrl } from '@next/lib/laravel';

type RouteContext = {
    params: Promise<{ path?: string[] }>;
};

const allowedMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

async function proxy(request: NextRequest, context: RouteContext): Promise<NextResponse> {
    const { path = [] } = await context.params;
    const upstreamUrl = laravelUrl(`/${path.map(encodeURIComponent).join('/')}`);
    upstreamUrl.search = request.nextUrl.search;

    const headers = new Headers();
    for (const name of [
        'accept',
        'content-type',
        'cookie',
        'x-csrf-token',
        'x-xsrf-token',
        'x-requested-with',
        'x-inertia',
        'x-inertia-version',
        'x-eqms-next-page',
        'referer',
    ]) {
        const value = request.headers.get(name);
        if (value) headers.set(name, value);
    }
    const referer = headers.get('referer');
    if (referer) {
        try {
            const refererUrl = new URL(referer);
            if (refererUrl.origin !== request.nextUrl.origin) {
                headers.delete('referer');
            }
        } catch {
            headers.delete('referer');
        }
    }
    headers.set('Accept', headers.get('Accept') ?? 'application/json');
    headers.set('X-Requested-With', 'XMLHttpRequest');

    try {
        const upstream = await fetch(upstreamUrl, {
            method: request.method,
            headers,
            body: request.method === 'GET' ? undefined : await request.arrayBuffer(),
            cache: 'no-store',
            redirect: 'manual',
        });
        const responseHeaders = new Headers();
        for (const name of ['cache-control', 'content-type', 'content-disposition', 'expires', 'pragma']) {
            const value = upstream.headers.get(name);
            if (value) responseHeaders.set(name, value);
        }
        const cookies = upstream.headers.getSetCookie();
        for (const cookie of cookies) responseHeaders.append('set-cookie', cookie);

        if (upstream.status >= 300 && upstream.status < 400) {
            const location = upstream.headers.get('location');
            const destination = location ? new URL(location, upstreamUrl) : null;
            responseHeaders.set('content-type', 'application/json; charset=utf-8');
            return new NextResponse(JSON.stringify({
                redirectTo: destination
                    ? `${destination.pathname}${destination.search}${destination.hash}`
                    : null,
            }), { status: 200, headers: responseHeaders });
        }

        return new NextResponse(upstream.body, {
            status: upstream.status,
            headers: responseHeaders,
        });
    } catch (error) {
        console.error('Laravel proxy request failed.', error);
        return NextResponse.json(
            { message: 'The Laravel backend could not be reached.' },
            { status: 502, headers: { 'Cache-Control': 'no-store' } },
        );
    }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
