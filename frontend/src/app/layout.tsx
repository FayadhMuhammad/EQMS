import type { Metadata } from 'next';
import { AmbientEffects } from '@next/components/ambient-effects';
import { SiteFooter } from '@next/components/site-footer';
import { SessionNavigationGuard } from '@next/components/session-navigation-guard';
import { RequestNotice } from '@next/components/request-notice';
import 'pdfjs-dist/web/pdf_viewer.css';
import './globals.css';

export const metadata: Metadata = {
    title: 'EQMS | Exam Question Management System',
    description: 'Exam Question Management System',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <script
                    dangerouslySetInnerHTML={{
                        __html: `try{var theme=localStorage.getItem('eqms-theme');document.documentElement.dataset.theme=theme==='dark'?'dark':'light'}catch{document.documentElement.dataset.theme='light'}if(document.readyState==='complete'){document.documentElement.dataset.eqmsBooted='true'}else{window.addEventListener('load',function(){document.documentElement.dataset.eqmsBooted='true'},{once:true})}`,
                    }}
                />
            </head>
            <body suppressHydrationWarning>
                <AmbientEffects />
                <div className="eqms-app-shell flex min-h-dvh flex-col">
                    {children}
                    <SiteFooter />
                </div>
                <RequestNotice />
                <SessionNavigationGuard />
            </body>
        </html>
    );
}
