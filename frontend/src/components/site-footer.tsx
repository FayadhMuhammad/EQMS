'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { EqmsMark } from '@/components/EqmsMark';
import { useLocale } from '@/components/LocaleContext';

export function SiteFooter() {
    const pathname = usePathname();
    const { t } = useLocale();

    if (pathname !== '/') {
        return null;
    }

    return (
        <footer className="site-footer mt-auto border-t border-surface/10 bg-navy text-surface/80 backdrop-blur-md">
            <div className="mx-auto grid max-w-7xl gap-10 px-6 py-16 sm:grid-cols-2 sm:px-8 sm:py-20 lg:grid-cols-[1.5fr_1fr_1fr] lg:gap-16">
                <section aria-labelledby="footer-about-heading">
                    <Link href="/" className="site-footer-brand inline-flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        <EqmsMark className="size-10 shrink-0" />
                        <span>
                            <span className="site-footer-brand-name block text-sm font-semibold tracking-[0.16em]">EQMS</span>
                            <span className="site-footer-brand-caption mt-0.5 block text-xs">{t('Academic assessment workspace')}</span>
                        </span>
                    </Link>
                    <h2 id="footer-about-heading" className="sr-only">{t('About EQMS')}</h2>
                    <p className="mt-5 max-w-md text-sm leading-6 text-surface/80">
                        {t('A dedicated workspace for preparing, organizing, and managing examination questions and papers.')}
                    </p>
                    <p className="mt-4 text-sm font-medium text-surface">Universiti Utara Malaysia</p>
                </section>

                <nav aria-labelledby="footer-links-heading">
                    <h2 id="footer-links-heading" className="text-sm font-semibold text-surface">{t('Explore EQMS')}</h2>
                    <ul className="mt-4 space-y-3 text-sm">
                        <li><a className="transition-colors hover:text-surface focus-visible:text-surface" href="#overview">{t('About the system')}</a></li>
                        <li><a className="transition-colors hover:text-surface focus-visible:text-surface" href="#features">{t('How it works')}</a></li>
                        <li><Link className="transition-colors hover:text-surface focus-visible:text-surface" href="/login" prefetch>{t('Sign in')}</Link></li>
                        <li><Link className="transition-colors hover:text-surface focus-visible:text-surface" href="/register" prefetch>{t('Lecturer registration')}</Link></li>
                    </ul>
                </nav>

                <section aria-labelledby="footer-contact-heading">
                    <h2 id="footer-contact-heading" className="text-sm font-semibold text-surface">{t('Contact and support')}</h2>
                    <p className="mt-4 text-sm leading-6">
                        {t('Need help with access or using the system? Contact the EQMS support team.')}
                    </p>
                    <dl className="mt-4 space-y-2 text-sm">
                        <div className="flex gap-2">
                            <dt className="font-medium text-surface/80">{t('Email')}</dt>
                            <dd><a className="transition-colors hover:text-surface focus-visible:text-surface" href="mailto:eqmsedu.site@gmail.com">eqmsedu.site@gmail.com</a></dd>
                        </div>
                        <div className="flex gap-2">
                            <dt className="font-medium text-surface/80">{t('Phone')}</dt>
                            <dd><a className="transition-colors hover:text-surface focus-visible:text-surface" href="tel:+60143287087">+60143287087</a></dd>
                        </div>
                    </dl>
                </section>
            </div>

            <div className="border-t border-surface/10">
                <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 text-xs text-surface/80 sm:flex-row sm:items-center sm:justify-between sm:px-8">
                    <div className="space-y-1">
                        <p>© {new Date().getFullYear()} EQMS · Universiti Utara Malaysia</p>
                        <p>{t('For authorized academic use.')}</p>
                    </div>
                    <div className="space-y-1 sm:text-right">
                        <p>{t('Project by')} <span className="font-medium text-surface">FAYADH MUHAMMAD</span></p>
                        <p>{t('Supervised by')} <span className="font-medium text-surface">DR. AMRAN BIN AHMAD</span></p>
                    </div>
                </div>
            </div>
        </footer>
    );
}
