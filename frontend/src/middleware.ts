import { NextResponse, type NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
    const response = NextResponse.next();

    if (request.nextUrl.pathname.startsWith('/images/')) {
        response.headers.set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
        return response;
    }

    response.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
    return response;
}

export const config = {
    matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
