export function laravelProxyUrl(url: string): string {
    const route = new URL(url, 'http://localhost');

    return `/api/laravel${route.pathname}${route.search}${route.hash}`;
}
