import { Link, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';

import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ConfirmationDialog';
import { EqmsMark } from '@/components/EqmsMark';
import { useLocale } from '@/components/LocaleContext';
import { ThemeToggle } from '@/components/ThemeToggle';

export interface WorkspaceLink {
    label: string;
    href: string;
    active: boolean;
    icon: 'dashboard' | 'courses' | 'templates' | 'papers' | 'questions' | 'review' | 'add';
}

interface WorkspaceNavigationProps {
    workspaceLabel: string;
    roleLabel: string;
    userName: string;
    links: WorkspaceLink[];
}

function NavigationIcon({ name }: { name: WorkspaceLink['icon'] }) {
    const paths: Record<WorkspaceLink['icon'], React.ReactNode> = {
        dashboard: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
        courses: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z" /><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h8" /></>,
        templates: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
        papers: <><path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" /><path d="M14 3v5h5M8 12h8M8 16h8" /></>,
        questions: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9a2.5 2.5 0 1 1 4.3 1.7c-1.2 1.1-1.9 1.4-1.9 3M12 17h.01" /></>,
        review: <><path d="M9 11 12 14 20 6" /><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h10" /></>,
        add: <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>,
    };

    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            {paths[name]}
        </svg>
    );
}

export function WorkspaceNavigation({ workspaceLabel, roleLabel, userName, links }: WorkspaceNavigationProps) {
    const { t } = useLocale();
    const { post, processing } = useForm({});
    const { confirm, dialog } = useConfirmation();
    const [collapsed, setCollapsed] = useState(false);
    const [preferencesLoaded, setPreferencesLoaded] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const activeLink = links.find((link) => link.active);
    const initials = userName.trim().charAt(0).toUpperCase() || 'U';
    const localizedWorkspaceLabel = t(workspaceLabel);
    const localizedRoleLabel = t(roleLabel);

    useEffect(() => {
        setCollapsed(window.localStorage.getItem('eqms-sidebar-collapsed') === 'true');
        setPreferencesLoaded(true);
    }, []);

    useEffect(() => {
        const mobileQuery = window.matchMedia('(max-width: 767px)');
        const updateViewport = () => {
            setIsMobile(mobileQuery.matches);
            if (!mobileQuery.matches) {
                setMobileOpen(false);
            }
        };

        updateViewport();
        mobileQuery.addEventListener('change', updateViewport);

        return () => mobileQuery.removeEventListener('change', updateViewport);
    }, []);

    useEffect(() => {
        if (preferencesLoaded) {
            window.localStorage.setItem('eqms-sidebar-collapsed', String(collapsed));
        }
    }, [collapsed, preferencesLoaded]);

    const logout = async (event: MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
        const confirmed = await confirm({
            title: 'Sign out?',
            message: 'Are you sure you want to sign out of EQMS?',
            confirmLabel: 'Sign out',
        });
        if (confirmed) post('/logout');
    };

    const toggleSidebar = () => {
        if (isMobile) {
            setMobileOpen((open) => !open);
            return;
        }

        setCollapsed((value) => !value);
    };

    return (
        <div className={`eqms-shell${collapsed ? ' eqms-shell-collapsed' : ''}`}>
            <header className="eqms-topbar">
                <button
                    type="button"
                    className="eqms-topbar-toggle eqms-mobile-toggle"
                    aria-label={t(
                        isMobile
                            ? mobileOpen ? 'Close navigation' : 'Open navigation'
                            : collapsed ? 'Expand navigation' : 'Collapse navigation'
                    )}
                    aria-expanded={isMobile ? mobileOpen : !collapsed}
                    aria-controls="eqms-workspace-sidebar"
                    onClick={toggleSidebar}
                >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 6h16M4 12h16M4 18h16" />
                    </svg>
                </button>
                <div className="eqms-topbar-page" aria-live="polite">{t(activeLink?.label ?? workspaceLabel)}</div>
                <div className="eqms-topbar-user">
                    <ThemeToggle />
                    <span className="eqms-sidebar-avatar" aria-hidden="true">{initials}</span>
                    <span>
                        <strong>{userName}</strong>
                        <small>{roleLabel}</small>
                    </span>
                </div>
            </header>

            {mobileOpen && (
                <button
                    type="button"
                    className="eqms-sidebar-backdrop"
                    aria-label="Close navigation"
                    onClick={() => setMobileOpen(false)}
                />
            )}
            <aside
                id="eqms-workspace-sidebar"
                className={`eqms-sidebar${collapsed ? ' eqms-sidebar-collapsed' : ''}${mobileOpen ? ' eqms-sidebar-open' : ''}`}
            >
                <div className="eqms-sidebar-header">
                    <Link href={links[0]?.href ?? '/'} className="eqms-sidebar-brand" onClick={() => setMobileOpen(false)} title={localizedWorkspaceLabel}>
                        <span className="eqms-sidebar-mark" aria-hidden="true"><EqmsMark /></span>
                        <span className="eqms-sidebar-brand-copy"><strong>EQMS</strong><small>{localizedWorkspaceLabel}</small></span>
                    </Link>
                    <button
                        type="button"
                        className="eqms-topbar-toggle eqms-sidebar-toggle"
                        aria-label={t(collapsed ? 'Expand navigation' : 'Collapse navigation')}
                        aria-expanded={!collapsed}
                        aria-controls="eqms-workspace-sidebar"
                        onClick={toggleSidebar}
                    >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    </button>
                </div>
                <nav aria-label={t(`${roleLabel} navigation`)} className="eqms-sidebar-nav">
                    <p className="eqms-sidebar-label">{t('Workspace')}</p>
                    {links.map((link) => (
                        <Link
                            key={link.href}
                            href={link.href}
                            aria-current={link.active ? 'page' : undefined}
                            className={`eqms-sidebar-link${link.active ? ' eqms-sidebar-link-active' : ''}`}
                            onClick={() => setMobileOpen(false)}
                            title={t(link.label)}
                        >
                            <NavigationIcon name={link.icon} />
                            <span>{t(link.label)}</span>
                        </Link>
                    ))}
                </nav>
                <div className="eqms-sidebar-account">
                    <div className="eqms-sidebar-user">
                        <span className="eqms-sidebar-avatar" aria-hidden="true">{initials}</span>
                        <span className="eqms-sidebar-user-copy"><strong>{userName}</strong><small>{localizedRoleLabel}</small></span>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={processing}
                        onClick={logout}
                        aria-label={t(processing ? 'Signing out...' : 'Sign out')}
                        className="eqms-sidebar-signout w-full rounded-lg text-[var(--charcoal)]"
                    >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M10 17l5-5-5-5M15 12H3M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
                        </svg>
                        <span>{t(processing ? 'Signing out...' : 'Sign out')}</span>
                    </Button>
                </div>
            </aside>
            {dialog}
        </div>
    );
}
