import { NextRequest, NextResponse } from 'next/server';
import { laravelUrl } from '@next/lib/laravel';

type RouteContext = {
    params: Promise<{ artifact: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
    const { artifact } = await context.params;
    if (!/^\d+$/.test(artifact)) {
        return NextResponse.json({ message: 'Invalid artifact identifier.' }, { status: 404 });
    }

    const cookie = request.headers.get('cookie');
    const upstream = await fetch(laravelUrl(`/admin/papers/artifacts/${artifact}/download`), {
        headers: {
            Accept: 'application/pdf',
            ...(cookie ? { Cookie: cookie } : {}),
        },
        cache: 'no-store',
        redirect: 'manual',
    });
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of ['content-type', 'content-disposition']) {
        const value = upstream.headers.get(name);
        if (value) headers.set(name, value);
    }
    for (const cookie of upstream.headers.getSetCookie()) headers.append('set-cookie', cookie);

    if (upstream.status >= 300 && upstream.status < 400) {
        const location = upstream.headers.get('location');
        if (location) {
            const destination = new URL(location, laravelUrl('/'));
            return NextResponse.redirect(
                destination.origin === laravelUrl('/').origin
                    ? new URL(`${destination.pathname}${destination.search}`, request.url)
                    : destination,
                303,
            );
        }
    }

    return new NextResponse(upstream.body, { status: upstream.status, headers });
}
