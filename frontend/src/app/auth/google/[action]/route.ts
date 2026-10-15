import { NextRequest, NextResponse } from 'next/server';
import { laravelUrl } from '@next/lib/laravel';

type RouteContext = {
    params: Promise<{ action: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
    const { action } = await context.params;
    if (!['redirect', 'register', 'callback'].includes(action)) {
        return NextResponse.json({ message: 'Unknown Google authentication action.' }, { status: 404 });
    }

    const upstreamUrl = laravelUrl(`/auth/google/${action}`);
    upstreamUrl.search = request.nextUrl.search;
    const cookie = request.headers.get('cookie');
    const upstream = await fetch(upstreamUrl, {
        headers: {
            Accept: 'text/html, application/xhtml+xml',
            ...(cookie ? { Cookie: cookie } : {}),
        },
        cache: 'no-store',
        redirect: 'manual',
    });
    const cookies = upstream.headers.getSetCookie();
    const location = upstream.headers.get('location');
    let response: NextResponse;

    if (upstream.status >= 300 && upstream.status < 400 && location) {
        const destination = new URL(location, upstreamUrl);
        const redirectUrl = destination.origin === upstreamUrl.origin
            ? new URL(`${destination.pathname}${destination.search}${destination.hash}`, request.url)
            : destination;
        response = NextResponse.redirect(redirectUrl, upstream.status === 302 ? 302 : 303);
    } else {
        response = new NextResponse(upstream.body, { status: upstream.status });
    }

    for (const cookie of cookies) response.headers.append('set-cookie', cookie);
    response.headers.set('Cache-Control', 'no-store');
    return response;
}
