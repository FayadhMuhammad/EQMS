export function formatMarks(value: number | string | null | undefined): string {
    if (value === null || value === undefined || value === '') {
        return '';
    }

    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? String(numericValue) : String(value);
}
