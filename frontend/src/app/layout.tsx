import type { Metadata } from 'next';
import { SiteFooter } from '@next/components/site-footer';
import { SessionNavigationGuard } from '@next/components/session-navigation-guard';
import { RequestNotice } from '@next/components/request-notice';
import './globals.css';

export const metadata: Metadata = {
    title: 'EQMS | UUM',
    description: 'Exam Question Management System',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="en">
            <body>
                <div className="flex min-h-dvh flex-col">
                    {children}
                    <SiteFooter />
                </div>
                <RequestNotice />
                <SessionNavigationGuard />
            </body>
        </html>
    );
}
