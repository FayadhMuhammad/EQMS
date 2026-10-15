export function SiteFooter() {
    return (
        <footer className="mt-auto border-t border-slate-900/5 bg-white/75 text-slate-600 backdrop-blur-md">
            <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr] lg:px-8 lg:py-14">
                <section aria-labelledby="footer-about-heading">
                    <a
                        href="/"
                        className="inline-flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                    >
                        <span className="flex size-11 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-sm font-bold tracking-wide text-blue-950">
                            EQ
                        </span>
                        <span>
                            <span className="block text-sm font-bold tracking-[0.16em] text-slate-950">EQMS</span>
                            <span className="mt-0.5 block text-xs text-slate-500">Academic assessment workspace</span>
                        </span>
                    </a>
                    <h2 id="footer-about-heading" className="sr-only">About EQMS</h2>
                    <p className="mt-5 max-w-md text-sm leading-6 text-slate-600">
                        A workspace for creating and organizing academic exam questions.
                    </p>
                </section>

                <section aria-labelledby="footer-access-heading">
                    <h2 id="footer-access-heading" className="text-sm font-semibold text-slate-900">Access and assistance</h2>
                    <p className="mt-4 text-sm leading-6 text-slate-600">
                        For account or access assistance, contact your EQMS administrator.
                    </p>
                </section>
            </div>

            <div className="border-t border-slate-900/5">
                <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
                    <p>© {new Date().getFullYear()} EQMS. Academic assessment workspace.</p>
                    <p>For authorized academic use.</p>
                </div>
            </div>
        </footer>
    );
}
