import { LegacyPage } from '@next/components/legacy-page';
import { getLaravelPage } from '@next/lib/laravel';

export const dynamic = 'force-dynamic';

type PageProps = {
    params: Promise<{ slug?: string[] }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LaravelPage({ params, searchParams }: PageProps) {
    const [{ slug }, query] = await Promise.all([params, searchParams]);
    const routePath = `/${(slug ?? []).map(encodeURIComponent).join('/')}`;
    const queryString = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
        if (Array.isArray(value)) value.forEach((entry) => queryString.append(key, entry));
        else if (value !== undefined) queryString.set(key, value);
    });
    const path = `${routePath}${queryString.size ? `?${queryString.toString()}` : ''}`;
    const page = await getLaravelPage(path);

    return <LegacyPage page={page} />;
}
