'use client';

import { useEffect, useState } from 'react';
import { Link } from '@inertiajs/react';
import { preload } from 'react-dom';

import { Button } from '@/components/ui/button';
import { EqmsMark } from '@/components/EqmsMark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLocale } from '@/components/LocaleContext';

export default function Landing() {
    preload('/images/university-campus.webp', { as: 'image', fetchPriority: 'high' });
    preload('/images/uum-dewan-mas.webp', { as: 'image', fetchPriority: 'low' });

    const [activeSlide, setActiveSlide] = useState(0);
    const { t } = useLocale();

    useEffect(() => {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        let intervalId: number | undefined;

        const updateAutoplay = () => {
            if (intervalId !== undefined) {
                window.clearInterval(intervalId);
                intervalId = undefined;
            }

            if (!reducedMotion.matches) {
                intervalId = window.setInterval(() => {
                    setActiveSlide((current) => (current === 0 ? 1 : 0));
                }, 7000);
            }
        };

        updateAutoplay();
        reducedMotion.addEventListener('change', updateAutoplay);

        return () => {
            if (intervalId !== undefined) window.clearInterval(intervalId);
            reducedMotion.removeEventListener('change', updateAutoplay);
        };
    }, []);

    return (
        <main className="landing-page public-page-scale">
            <section className={`landing-hero${activeSlide === 1 ? ' landing-hero-slide-1' : ''}`} aria-labelledby="landing-title">
                <header className="landing-nav">
                    <Link href="/" aria-label={t('EQMS home')} className="landing-brand">
                        <span className="landing-brand-mark" aria-hidden="true">
                            <EqmsMark />
                        </span>
                        <span>
                            <span className="landing-brand-name">EQMS</span>
                            <span className="landing-brand-caption">{t('EXAM QUESTION MANAGEMENT SYSTEM')}</span>
                        </span>
                    </Link>
                    <nav aria-label={t('Main navigation')} className="landing-nav-links">
                        <ThemeToggle />
                        <a href="#overview">{t('About EQMS')}</a>
                        <a href="#features">{t('How it works')}</a>
                    </nav>
                </header>

                <div className="landing-hero-content">
                    <p className="landing-eyebrow">Universiti Utara Malaysia</p>
                    <h1 id="landing-title">{t('Thoughtful questions')}<br />{t('Stronger assessments')}</h1>
                    <p className="landing-hero-copy">
                        {t('Build course aligned questions and prepare examination papers in one academic workspace.')}
                    </p>
                    <div className="landing-hero-actions">
                        <Button asChild size="lg" className="landing-primary-action">
                            <Link href="/login" prefetch>{t('Sign in')}</Link>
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
                    <p className="landing-section-label">{t('A workspace for academic assessment')}</p>
                    <h2 id="overview-title">{t('Welcome to EQMS')}</h2>
                    <p>
                        {t('EQMS brings question authoring, course outcomes, and examination paper preparation into a clearer academic workflow for the School of Computing.')}
                    </p>
                </div>
            </section>

            <section id="features" className="landing-features" aria-labelledby="features-title">
                <div className="landing-features-heading">
                    <h2 id="features-title">{t('Assessment, organised.')}</h2>
                    <p>{t('Course context, questions, and examination papers in one academic workspace.')}</p>
                    <figure className="landing-features-photo">
                        <img
                            src="/images/examination-hall.png"
                            alt={t('Rows of desks prepared for a university examination')}
                            width="639"
                            height="480"
                            loading="lazy"
                        />
                    </figure>
                </div>
                <div className="landing-capabilities">
                    <article>
                        <h3>{t('Course alignment')}</h3>
                        <p>{t('Keep topics and learning outcomes connected to each course.')}</p>
                    </article>
                    <article>
                        <h3>{t('Question bank')}</h3>
                        <p>{t('Build and organise questions with their assessment details.')}</p>
                    </article>
                    <article>
                        <h3>{t('Paper preparation')}</h3>
                        <p>{t('Select questions, set their order, and prepare the exam.')}</p>
                    </article>
                </div>
            </section>

            <section className="landing-paper-flow">
                <div className="landing-paper-flow-heading">
                    <h2>{t('How it works?')}</h2>
                </div>
                <ol className="landing-flow-list">
                    <li>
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
                    <li>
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
                    <li>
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
