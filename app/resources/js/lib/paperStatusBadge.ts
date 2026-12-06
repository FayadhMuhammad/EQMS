export function paperStatusBadgeClass(status: string): string {
    switch (status.toLowerCase()) {
        case 'approved':
            return 'bg-success-bg text-success';
        case 'pending':
        case 'pending_review':
            return 'bg-warning-bg text-warning';
        case 'generated':
            return 'bg-primary-tint text-primary';
        default:
            return 'bg-primary-tint text-primary';
    }
}
