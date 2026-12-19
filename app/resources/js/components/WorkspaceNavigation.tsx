import { Link, useForm, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent } from 'react';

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

interface WorkspaceNotification {
    id: string;
    type: 'approval' | 'review' | 'deadline';
    title: string;
    description: string;
    href: string;
    isRead: boolean;
    overdue?: boolean;
}

interface WorkspacePageProps {
    [key: string]: unknown;
    workspaceNotifications?: {
        count: number;
        total: number;
        items: WorkspaceNotification[];
    };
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
    const { workspaceNotifications } = usePage<WorkspacePageProps>().props;
    const { post, processing } = useForm({});
    const notificationForm = useForm({});
    const allNotificationsForm = useForm({});
    const passwordForm = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });
    const { confirm, dialog } = useConfirmation();
    const settingsDialogRef = useRef<HTMLDialogElement>(null);
    const notificationsRef = useRef<HTMLDivElement>(null);
    const notificationsButtonRef = useRef<HTMLButtonElement>(null);
    const [collapsed, setCollapsed] = useState(false);
    const [preferencesLoaded, setPreferencesLoaded] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [notificationsOpen, setNotificationsOpen] = useState(false);
    const [markingNotificationId, setMarkingNotificationId] = useState<string | null>(null);
    const [notificationActionMessage, setNotificationActionMessage] = useState<string | null>(null);
    const [passwordUpdated, setPasswordUpdated] = useState(false);
    const activeLink = links.find((link) => link.active);
    const initials = userName.trim().charAt(0).toUpperCase() || 'U';
    const localizedWorkspaceLabel = t(workspaceLabel);
    const localizedRoleLabel = t(roleLabel);
    const notificationFeed = workspaceNotifications ?? { count: 0, total: 0, items: [] };
    const notificationLabel = notificationFeed.count > 0
        ? `${t('Notifications')}: ${notificationFeed.count}`
        : t('Notifications');

    useEffect(() => {
        if (!notificationsOpen) return;

        const closeOnOutsideClick = (event: globalThis.PointerEvent) => {
            if (event.target instanceof Node && !notificationsRef.current?.contains(event.target)) {
                setNotificationsOpen(false);
            }
        };
        const closeOnEscape = (event: globalThis.KeyboardEvent) => {
            if (event.key === 'Escape') {
                setNotificationsOpen(false);
                notificationsButtonRef.current?.focus();
            }
        };

        document.addEventListener('pointerdown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);

        return () => {
            document.removeEventListener('pointerdown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [notificationsOpen]);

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
            destructive: true,
            confirmClassName: 'eqms-dialog-signout',
        });
        if (confirmed) post('/logout');
    };

    const updatePassword = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        passwordForm.put('/settings/password', {
            preserveScroll: true,
            onSuccess: () => {
                passwordForm.reset();
                setPasswordUpdated(true);
            },
        });
    };

    const toggleSidebar = () => {
        if (isMobile) {
            setMobileOpen((open) => !open);
            return;
        }

        setCollapsed((value) => !value);
    };

    const openSettings = () => {
        setMobileOpen(false);
        const settingsDialog = settingsDialogRef.current;
        if (settingsDialog && !settingsDialog.open) settingsDialog.showModal();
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
                    <div className="eqms-notifications" ref={notificationsRef}>
                        <button
                            ref={notificationsButtonRef}
                            type="button"
                            className="eqms-notifications-toggle"
                            aria-label={notificationLabel}
                            aria-expanded={notificationsOpen}
                            aria-controls="eqms-notifications-panel"
                            title={notificationLabel}
                            onClick={() => {
                                if (!notificationsOpen) setNotificationActionMessage(null);
                                setNotificationsOpen((open) => !open);
                            }}
                        >
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                                <path d="M10 21h4" />
                            </svg>
                            {notificationFeed.count > 0 && (
                                <span className="eqms-notifications-badge" aria-hidden="true">
                                    {notificationFeed.count > 9 ? '9+' : notificationFeed.count}
                                </span>
                            )}
                        </button>
                        {notificationsOpen && (
                            <div
                                id="eqms-notifications-panel"
                                className="eqms-notifications-panel"
                                role="region"
                                aria-labelledby="eqms-notifications-title"
                            >
                                <div className="eqms-notifications-heading">
                                    <h2 id="eqms-notifications-title">{t('Notifications')}</h2>
                                    {notificationFeed.count > 0 && (
                                        <div className="eqms-notifications-heading-actions">
                                            <button
                                                type="button"
                                                className="eqms-notifications-mark-all"
                                                aria-label={t('Mark all notifications as read')}
                                                title={t('Mark all notifications as read')}
                                                disabled={allNotificationsForm.processing}
                                                onClick={() => {
                                                    allNotificationsForm.post('/workspace-notifications/read-all', {
                                                        preserveScroll: true,
                                                        onSuccess: () => setNotificationActionMessage(t('All notifications marked as read')),
                                                    });
                                                }}
                                            >
                                                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                                    <path d="m3.5 12.5 4 4L17 7" />
                                                    <path d="m12 16 1.5 1.5L21 10" />
                                                </svg>
                                                <span>{t('Mark all read')}</span>
                                            </button>
                                            <span>{notificationFeed.count}</span>
                                        </div>
                                    )}
                                </div>
                                {notificationActionMessage && (
                                    <p className="eqms-notifications-feedback" role="status">
                                        {notificationActionMessage}
                                    </p>
                                )}
                                {notificationFeed.items.length > 0 ? (
                                    <ul className="eqms-notifications-list">
                                        {notificationFeed.items.map((notification) => (
                                            <li key={notification.id} className="eqms-notifications-row">
                                                <Link
                                                    href={notification.href}
                                                    className="eqms-notifications-item"
                                                    data-kind={notification.type}
                                                    data-overdue={notification.overdue ? 'true' : undefined}
                                                    data-read={notification.isRead ? 'true' : 'false'}
                                                    onClick={() => setNotificationsOpen(false)}
                                                >
                                                    <span className="eqms-notifications-marker" aria-hidden="true" />
                                                    <span className="eqms-notifications-copy">
                                                        <strong>{t(notification.title)}</strong>
                                                        <small>{t(notification.description)}</small>
                                                    </span>
                                                </Link>
                                                {notification.isRead ? (
                                                    <span className="eqms-notifications-read-status" aria-label={t('Read')} title={t('Read')}>
                                                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                            <path d="m5 12 4 4L19 6" />
                                                        </svg>
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="eqms-notifications-mark-read"
                                                        aria-label={`${t('Mark as read')}: ${t(notification.title)}`}
                                                        title={t('Mark as read')}
                                                        disabled={markingNotificationId === notification.id}
                                                        onClick={() => {
                                                            setMarkingNotificationId(notification.id);
                                                            notificationForm.post(`/workspace-notifications/${encodeURIComponent(notification.id)}/read`, {
                                                                preserveScroll: true,
                                                                onFinish: () => setMarkingNotificationId(null),
                                                            });
                                                        }}
                                                    >
                                                        {markingNotificationId === notification.id ? (
                                                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="animate-spin">
                                                                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
                                                                <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                                                            </svg>
                                                        ) : (
                                                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                                                <path d="m5 12 4 4L19 6" />
                                                            </svg>
                                                        )}
                                                    </button>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <div className="eqms-notifications-empty" role="status">
                                        <span className="eqms-notifications-empty-icon" aria-hidden="true">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                                <circle cx="12" cy="12" r="9" />
                                                <path d="m8 12 2.5 2.5L16 9" />
                                            </svg>
                                        </span>
                                        <strong>{t('No notifications yet')}</strong>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    <ThemeToggle />
                    <span className="eqms-sidebar-avatar" aria-hidden="true">{initials}</span>
                    <span>
                        <strong>{userName}</strong>
                        <small>{roleLabel}</small>
                    </span>
                </div>
                <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={processing}
                    onClick={logout}
                    aria-label={t(processing ? 'Signing out...' : 'Sign out')}
                    title={t(processing ? 'Signing out...' : 'Sign out')}
                    className="eqms-topbar-signout"
                >
                    <span>{t(processing ? 'Signing out...' : 'Sign out')}</span>
                </Button>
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
                        <span className="eqms-sidebar-mark" aria-hidden="true"><EqmsMark idPrefix="workspace-sidebar" /></span>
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
                    <button
                        type="button"
                        className="eqms-sidebar-settings"
                        onClick={openSettings}
                        aria-label={t('Settings')}
                        title={t('Settings')}
                    >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M10 2.8h4l.6 2.1a7.2 7.2 0 0 1 1.6.9l2.1-.6 2 3.5-1.5 1.5v2l1.5 1.5-2 3.5-2.1-.6a7.2 7.2 0 0 1-1.6.9l-.6 2.1h-4l-.6-2.1a7.2 7.2 0 0 1-1.6-.9l-2.1.6-2-3.5 1.5-1.5v-2L3.7 8.7l2-3.5 2.1.6a7.2 7.2 0 0 1 1.6-.9L10 2.8z" />
                            <circle cx="12" cy="12" r="3" />
                        </svg>
                        <span>{t('Settings')}</span>
                    </button>
                </div>
            </aside>
            <dialog
                ref={settingsDialogRef}
                className="eqms-settings-dialog"
                aria-labelledby="eqms-settings-title"
                onClose={() => {
                    passwordForm.reset();
                    passwordForm.clearErrors();
                    setPasswordUpdated(false);
                }}
                onClick={(event) => {
                    if (event.target === event.currentTarget) event.currentTarget.close();
                }}
            >
                <div className="eqms-settings-content">
                    <header className="eqms-settings-header">
                        <div>
                            <h2 id="eqms-settings-title">{t('Settings')}</h2>
                        </div>
                        <button
                            type="button"
                            className="eqms-settings-close"
                            onClick={() => settingsDialogRef.current?.close()}
                            aria-label={t('Close settings')}
                        >
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                                <path d="m6 6 12 12M18 6 6 18" />
                            </svg>
                        </button>
                    </header>
                    <section className="eqms-settings-section" aria-labelledby="eqms-settings-workspace">
                        <h3 id="eqms-settings-workspace">{t('Workspace')}</h3>
                        <div className="eqms-settings-details">
                            <div><span>{t('Account')}</span><strong>{userName}</strong></div>
                            <div><span>{t('Workspace')}</span><strong>{localizedWorkspaceLabel}</strong></div>
                            <div><span>{t('Role')}</span><strong>{localizedRoleLabel}</strong></div>
                        </div>
                    </section>
                    <section className="eqms-settings-section" aria-labelledby="eqms-settings-appearance">
                        <h3 id="eqms-settings-appearance">{t('Appearance')}</h3>
                        <div className="eqms-settings-row">
                            <div>
                                <strong>{t('Color theme')}</strong>
                                <span>{t('Choose light or dark mode for your workspace.')}</span>
                            </div>
                            <ThemeToggle />
                        </div>
                    </section>
                    <section className="eqms-settings-section" aria-labelledby="eqms-settings-security">
                        <h3 id="eqms-settings-security">{t('Security')}</h3>
                        <form className="eqms-settings-password-form" onSubmit={updatePassword}>
                            <p>{t('Change your password to keep your account secure.')}</p>
                            <label className="eqms-settings-field" htmlFor="eqms-current-password">
                                <span>{t('Current password')}</span>
                                <input
                                    id="eqms-current-password"
                                    className="eqms-settings-input"
                                    type="password"
                                    autoComplete="current-password"
                                    required
                                    value={passwordForm.data.current_password}
                                    aria-invalid={Boolean(passwordForm.errors.current_password)}
                                    aria-describedby={passwordForm.errors.current_password ? 'eqms-current-password-error' : undefined}
                                    onChange={(event) => {
                                        passwordForm.setData('current_password', event.currentTarget.value);
                                        passwordForm.clearErrors('current_password');
                                        setPasswordUpdated(false);
                                    }}
                                />
                                {passwordForm.errors.current_password && (
                                    <span id="eqms-current-password-error" className="eqms-settings-password-error" role="alert">
                                        {passwordForm.errors.current_password}
                                    </span>
                                )}
                            </label>
                            <label className="eqms-settings-field" htmlFor="eqms-new-password">
                                <span>{t('New password')}</span>
                                <input
                                    id="eqms-new-password"
                                    className="eqms-settings-input"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={8}
                                    required
                                    value={passwordForm.data.password}
                                    aria-invalid={Boolean(passwordForm.errors.password)}
                                    aria-describedby={passwordForm.errors.password ? 'eqms-new-password-error' : undefined}
                                    onChange={(event) => {
                                        passwordForm.setData('password', event.currentTarget.value);
                                        passwordForm.clearErrors('password');
                                        setPasswordUpdated(false);
                                    }}
                                />
                                {passwordForm.errors.password && (
                                    <span id="eqms-new-password-error" className="eqms-settings-password-error" role="alert">
                                        {passwordForm.errors.password}
                                    </span>
                                )}
                            </label>
                            <label className="eqms-settings-field" htmlFor="eqms-password-confirmation">
                                <span>{t('Confirm new password')}</span>
                                <input
                                    id="eqms-password-confirmation"
                                    className="eqms-settings-input"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={8}
                                    required
                                    value={passwordForm.data.password_confirmation}
                                    aria-invalid={Boolean(passwordForm.errors.password_confirmation)}
                                    aria-describedby={passwordForm.errors.password_confirmation ? 'eqms-password-confirmation-error' : undefined}
                                    onChange={(event) => {
                                        passwordForm.setData('password_confirmation', event.currentTarget.value);
                                        passwordForm.clearErrors('password_confirmation');
                                        setPasswordUpdated(false);
                                    }}
                                />
                                {passwordForm.errors.password_confirmation && (
                                    <span id="eqms-password-confirmation-error" className="eqms-settings-password-error" role="alert">
                                        {passwordForm.errors.password_confirmation}
                                    </span>
                                )}
                            </label>
                            <Button
                                type="submit"
                                disabled={passwordForm.processing}
                                className="eqms-settings-password-submit"
                            >
                                {t(passwordForm.processing ? 'Updating password...' : 'Update password')}
                            </Button>
                            {passwordUpdated && (
                                <p className="eqms-settings-password-status" role="status">
                                    {t('Password updated successfully.')}
                                </p>
                            )}
                        </form>
                    </section>
                    <p className="eqms-settings-note">{t('Theme and sidebar preferences are saved on this device.')}</p>
                </div>
            </dialog>
            {dialog}
        </div>
    );
}
