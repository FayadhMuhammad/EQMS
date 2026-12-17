import { EqmsMark } from '@/components/EqmsMark';

export function SiteFooter() {
    return (
        <footer className="mt-auto border-t border-border/5 bg-surface/75 text-muted-text backdrop-blur-md">
            <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr] lg:px-8 lg:py-14">
                <section aria-labelledby="footer-about-heading">
                    <a
                        href="/"
                        className="inline-flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        <span className="flex size-11 items-center justify-center text-navy">
                            <EqmsMark idPrefix="site-footer" className="size-9" />
                        </span>
                        <span>
                            <span className="block text-sm font-bold tracking-[0.16em] text-ink">EQMS</span>
                            <span className="mt-0.5 block text-xs text-muted-text">Academic assessment workspace</span>
                        </span>
                    </a>
                    <h2 id="footer-about-heading" className="sr-only">About EQMS</h2>
                    <p className="mt-5 max-w-md text-sm leading-6 text-muted-text">
                        A workspace for creating and organizing academic exam questions.
                    </p>
                </section>

                <section aria-labelledby="footer-access-heading">
                    <h2 id="footer-access-heading" className="text-sm font-semibold text-ink">Access and assistance</h2>
                    <p className="mt-4 text-sm leading-6 text-muted-text">
                        For account or access assistance, contact your EQMS administrator.
                    </p>
                </section>
            </div>

            <div className="border-t border-border/5">
                <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-muted-text sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
                    <p>© {new Date().getFullYear()} EQMS. Academic assessment workspace.</p>
                    <p>For authorized academic use.</p>
                </div>
            </div>
        </footer>
    );
}
