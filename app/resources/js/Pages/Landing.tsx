'use client';

import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link } from '@inertiajs/react';
import { preload } from 'react-dom';

import { Button } from '@/components/ui/button';
import { EqmsMark } from '@/components/EqmsMark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLocale } from '@/components/LocaleContext';

function updateCardTilt(event: ReactPointerEvent<HTMLElement>): void {
    if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const { currentTarget, clientX, clientY } = event;
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    if (width === 0 || height === 0) return;

    const x = Math.max(0, Math.min(1, (clientX - left) / width));
    const y = Math.max(0, Math.min(1, (clientY - top) / height));
    const maxTilt = 8;

    currentTarget.style.setProperty('--landing-card-tilt-x', `${((0.5 - y) * maxTilt).toFixed(2)}deg`);
    currentTarget.style.setProperty('--landing-card-tilt-y', `${((x - 0.5) * maxTilt).toFixed(2)}deg`);
}

function resetCardTilt(event: ReactPointerEvent<HTMLElement>): void {
    event.currentTarget.style.removeProperty('--landing-card-tilt-x');
    event.currentTarget.style.removeProperty('--landing-card-tilt-y');
}

export default function Landing() {
    preload('/images/university-campus.webp', { as: 'image', fetchPriority: 'high' });
    preload('/images/uum-dewan-mas.webp', { as: 'image', fetchPriority: 'low' });

    const [activeSlide, setActiveSlide] = useState(0);
    const [featureSlide, setFeatureSlide] = useState(0);
    const { t } = useLocale();
    const landingHighlights = [
        { title: t('Thoughtful questions'), accent: t('by design') },
        { title: t('Learning outcomes'), accent: t('in focus') },
        { title: t('Question bank'), accent: t('well organised') },
        { title: t('Exam papers'), accent: t('ready to prepare') },
        { title: t('PDF export'), accent: t('print-ready') },
    ];

    useEffect(() => {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        let intervalId: number | undefined;
        let featureIntervalId: number | undefined;

        const updateAutoplay = () => {
            if (intervalId !== undefined) {
                window.clearInterval(intervalId);
                intervalId = undefined;
            }
            if (featureIntervalId !== undefined) {
                window.clearInterval(featureIntervalId);
                featureIntervalId = undefined;
            }

            if (!reducedMotion.matches) {
                intervalId = window.setInterval(() => {
                    setActiveSlide((current) => (current === 0 ? 1 : 0));
                }, 7000);
                featureIntervalId = window.setInterval(() => {
                    setFeatureSlide((current) => (current === 0 ? 1 : 0));
                }, 7000);
            }
        };

        updateAutoplay();
        reducedMotion.addEventListener('change', updateAutoplay);

        return () => {
            if (intervalId !== undefined) window.clearInterval(intervalId);
            if (featureIntervalId !== undefined) window.clearInterval(featureIntervalId);
            reducedMotion.removeEventListener('change', updateAutoplay);
        };
    }, []);

    useEffect(() => {
        const page = document.querySelector<HTMLElement>('.landing-page');
        if (!page) return;

        const targets = Array.from(page.querySelectorAll<HTMLElement>('[data-scroll-reveal]'));
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        let observer: IntersectionObserver | undefined;
        let scrollFrameId: number | undefined;

        const revealPassedTargets = () => {
            if (scrollFrameId !== undefined) return;

            scrollFrameId = window.requestAnimationFrame(() => {
                scrollFrameId = undefined;
                const revealLine = window.innerHeight * 1.08;

                targets.forEach((target) => {
                    if (
                        !target.classList.contains('is-scroll-revealed') &&
                        target.getBoundingClientRect().top <= revealLine
                    ) {
                        target.classList.add('is-scroll-revealed');
                        observer?.unobserve(target);
                    }
                });
            });
        };

        const updateScrollReveal = () => {
            observer?.disconnect();
            window.removeEventListener('scroll', revealPassedTargets);
            if (scrollFrameId !== undefined) {
                window.cancelAnimationFrame(scrollFrameId);
                scrollFrameId = undefined;
            }

            if (reducedMotion.matches || !('IntersectionObserver' in window)) {
                page.classList.remove('landing-scroll-reveal-ready');
                targets.forEach((target) => target.classList.add('is-scroll-revealed'));
                return;
            }

            page.classList.add('landing-scroll-reveal-ready');
            observer = new IntersectionObserver((entries, currentObserver) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-scroll-revealed');
                        currentObserver.unobserve(entry.target);
                    }
                });
            }, {
                rootMargin: '0px 0px -8% 0px',
                threshold: 0.12,
            });

            targets
                .filter((target) => !target.classList.contains('is-scroll-revealed'))
                .forEach((target) => observer?.observe(target));
            window.addEventListener('scroll', revealPassedTargets, { passive: true });
            revealPassedTargets();
        };

        updateScrollReveal();
        reducedMotion.addEventListener('change', updateScrollReveal);

        return () => {
            observer?.disconnect();
            window.removeEventListener('scroll', revealPassedTargets);
            if (scrollFrameId !== undefined) window.cancelAnimationFrame(scrollFrameId);
            reducedMotion.removeEventListener('change', updateScrollReveal);
            page.classList.remove('landing-scroll-reveal-ready');
        };
    }, []);

    return (
        <main className="landing-page public-page-scale">
            <section className={`landing-hero${activeSlide === 1 ? ' landing-hero-slide-1' : ''}`} aria-labelledby="landing-title">
                <header className="landing-nav">
                    <Link href="/" aria-label={t('EQMS home')} className="landing-brand">
                        <span className="landing-brand-mark" aria-hidden="true">
                            <EqmsMark idPrefix="landing-brand" />
                        </span>
                        <span>
                            <span className="landing-brand-name">EQMS</span>
                        </span>
                    </Link>
                    <nav aria-label={t('Main navigation')} className="landing-nav-links">
                        <ThemeToggle />
                        <a href="#overview" className="landing-nav-desktop-link">{t('About EQMS')}</a>
                        <a href="#features" className="landing-nav-desktop-link">{t('How it works')}</a>
                        <Button asChild size="sm" className="landing-nav-sign-in">
                            <Link href="/login" prefetch>{t('Sign in')}</Link>
                        </Button>
                    </nav>
                </header>

                <div className="landing-hero-content">
                    <p className="landing-eyebrow">{t('EXAM QUESTION MANAGEMENT SYSTEM')}</p>
                    <h1
                        id="landing-title"
                        aria-label={`${t('Thoughtful questions')} ${t('Stronger assessments')}`}
                    >
                        <span className="landing-hero-title-line">
                            <span className="landing-hero-title-base">{t('Thoughtful questions')}</span>
                            <span className="landing-hero-title-gradient" aria-hidden="true">
                                {t('Thoughtful questions')}
                            </span>
                        </span>
                        <br />
                        <span className="landing-hero-title-line">
                            <span className="landing-hero-title-base">{t('Stronger assessments')}</span>
                            <span className="landing-hero-title-gradient" aria-hidden="true">
                                {t('Stronger assessments')}
                            </span>
                        </span>
                    </h1>
                    <p className="landing-hero-copy">
                        {t('Build course aligned questions and prepare examination papers in one academic workspace.')}
                    </p>
                    <div className="landing-hero-actions">
                        <Button asChild size="lg" className="landing-primary-action">
                            <Link href="/register" prefetch>
                                <span className="landing-primary-action-label">{t('Get Started')}</span>
                            </Link>
                        </Button>
                        <a className="landing-secondary-action" href="#features">
                            {t('Explore')}
                        </a>
                    </div>
                </div>
                <div className="landing-hero-pagination" role="group" aria-label={t('Campus photo slides')}>
                    <button
                        type="button"
                        aria-label={t('Show campus photo 1')}
                        aria-pressed={activeSlide === 0}
                        onClick={() => setActiveSlide(0)}
                    />
                    <button
                        type="button"
                        aria-label={t('Show campus photo 2')}
                        aria-pressed={activeSlide === 1}
                        onClick={() => setActiveSlide(1)}
                    />
                </div>
            </section>

            <section id="overview" className="landing-intro" aria-labelledby="overview-title">
                <div>
                    <p className="landing-section-label" data-scroll-reveal>{t('A workspace for academic assessment')}</p>
                    <h2 id="overview-title" className="landing-intro-title" data-scroll-reveal>
                        {t('Welcome to')} <span className="landing-intro-title-accent">EQMS</span>
                    </h2>
                    <p data-scroll-reveal>
                        {t('EQMS brings question authoring, course outcomes, and examination paper preparation into a clearer academic workflow for the School of Computing.')}
                    </p>
                </div>
            </section>

            <section className="landing-highlights-rail" aria-label={t('EQMS at a glance')} data-scroll-reveal>
                <div
                    className="landing-highlights-window"
                    role="group"
                    aria-label={t('EQMS highlights')}
                    tabIndex={0}
                >
                    <div className="landing-highlights-track">
                        {[0, 1, 2, 3].map((copy) => (
                            <ul
                                key={copy}
                                className="landing-highlights-list"
                                aria-label={copy === 0 ? t('EQMS highlights') : undefined}
                                aria-hidden={copy !== 0}
                            >
                                {landingHighlights.map((highlight) => (
                                    <li key={highlight.title}>
                                        <span className="landing-highlights-label">{highlight.title}</span>
                                        <span className="landing-highlights-accent">{highlight.accent}</span>
                                    </li>
                                ))}
                            </ul>
                        ))}
                    </div>
                </div>
            </section>

            <section id="features" className="landing-features" aria-labelledby="features-title">
                <div className="landing-features-heading">
                    <h2 id="features-title" data-scroll-reveal>{t('Better papers start here!')}</h2>
                    <p data-scroll-reveal>{t('Course context, questions, and examination papers in one academic workspace.')}</p>
                    <figure className="landing-features-photo" data-scroll-reveal>
                        <img
                            className={featureSlide === 0 ? 'is-active' : ''}
                            src="/images/examination-hall.png"
                            alt={t('Rows of desks prepared for a university examination')}
                            width="639"
                            height="480"
                            loading="lazy"
                            aria-hidden={featureSlide !== 0}
                        />
                        <img
                            className={featureSlide === 1 ? 'is-active' : ''}
                            src="/images/examination-hall-audience.png"
                            alt={t('Students taking an examination in a large hall')}
                            width="679"
                            height="452"
                            loading="lazy"
                            aria-hidden={featureSlide !== 1}
                        />
                        <div className="landing-features-photo-pagination" role="group" aria-label={t('Assessment photos')}>
                            <button
                                type="button"
                                aria-label={t('Show examination photo 1')}
                                aria-pressed={featureSlide === 0}
                                onClick={() => setFeatureSlide(0)}
                            />
                            <button
                                type="button"
                                aria-label={t('Show examination photo 2')}
                                aria-pressed={featureSlide === 1}
                                onClick={() => setFeatureSlide(1)}
                            />
                        </div>
                    </figure>
                </div>
                <div className="landing-capabilities">
                    <article data-scroll-reveal onPointerMove={updateCardTilt} onPointerLeave={resetCardTilt}>
                        <h3>{t('Course alignment')}</h3>
                        <p>{t('Keep topics and learning outcomes connected to each course.')}</p>
                    </article>
                    <article data-scroll-reveal onPointerMove={updateCardTilt} onPointerLeave={resetCardTilt}>
                        <h3>{t('Question bank')}</h3>
                        <p>{t('Build and organise questions with their assessment details.')}</p>
                    </article>
                    <article data-scroll-reveal onPointerMove={updateCardTilt} onPointerLeave={resetCardTilt}>
                        <h3>{t('Paper preparation')}</h3>
                        <p>{t('Select questions, set their order, and prepare the exam.')}</p>
                    </article>
                </div>
            </section>

            <section className="landing-paper-flow">
                <div className="landing-paper-flow-heading" data-scroll-reveal>
                    <h2>{t('How it works?')}</h2>
                </div>
                <ol className="landing-flow-list">
                    <li data-scroll-reveal onPointerMove={updateCardTilt} onPointerLeave={resetCardTilt}>
                        <div className="landing-flow-step-mark">
                            <span aria-hidden="true">01</span>
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" />
                                <path d="M4 5.5v16M8 7h8M8 11h8" />
                            </svg>
                        </div>
                        <h3>{t('Choose questions')}</h3>
                        <p>{t('Select the questions for your course and arrange them in order.')}</p>
                    </li>
                    <li data-scroll-reveal onPointerMove={updateCardTilt} onPointerLeave={resetCardTilt}>
                        <div className="landing-flow-step-mark">
                            <span aria-hidden="true">02</span>
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="5" y="4" width="14" height="17" rx="2" />
                                <path d="M9 4.5h6a1.5 1.5 0 0 0-1.5-1.5h-3A1.5 1.5 0 0 0 9 4.5zM9 10h6M9 14h6M9 18h3" />
                            </svg>
                        </div>
                        <h3>{t('Add exam details')}</h3>
                        <p>{t('Enter the examination information that belongs to this paper.')}</p>
                    </li>
                    <li data-scroll-reveal onPointerMove={updateCardTilt} onPointerLeave={resetCardTilt}>
                        <div className="landing-flow-step-mark">
                            <span aria-hidden="true">03</span>
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
                                <path d="M14 3v5h5M9 14h6M9 17h4" />
                                <path d="M12 11v-2m0 0-2 2m2-2 2 2" />
                            </svg>
                        </div>
                        <h3>{t('Generate the PDF')}</h3>
                        <p>{t('Produce a paper using the active template and selected questions.')}</p>
                    </li>
                </ol>
            </section>

        </main>
    );
}
