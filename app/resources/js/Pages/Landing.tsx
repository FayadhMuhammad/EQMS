'use client';

import { Button } from '@/components/ui/button';

const features = [
    {
        title: 'Build a focused question bank',
        description: 'Create and organize examination questions with course details and review status.',
    },
    {
        title: 'Keep course outcomes in view',
        description: 'Maintain courses, topics, and learning outcomes as part of the academic setup.',
    },
    {
        title: 'Prepare examination papers',
        description: 'Bring questions together in the paper workflow and generate examination PDFs.',
    },
];

export default function Landing() {
    return (
        <main className="landing-page">
            <section className="landing-hero" aria-labelledby="landing-title">
                <header className="landing-nav">
                    <a href="/" aria-label="EQMS home" className="landing-brand">
                        <span className="landing-brand-mark" aria-hidden="true">
                            EQ
                        </span>
                        <span>
                            <span className="landing-brand-name">EQMS</span>
                            <span className="landing-brand-caption">School of Computing</span>
                        </span>
                    </a>
                    <nav aria-label="Main navigation" className="landing-nav-links">
                        <a href="#overview">About EQMS</a>
                        <a href="#features">How it works</a>
                    </nav>
                </header>

                <div className="landing-hero-content">
                    <p className="landing-eyebrow">Universiti Utara Malaysia</p>
                    <h1 id="landing-title">Thoughtful questions.<br />Stronger assessments.</h1>
                    <p className="landing-hero-copy">
                        Build course-aligned questions and prepare examination papers in one academic workspace.
                    </p>
                    <div className="landing-hero-actions">
                        <Button asChild size="lg" className="landing-primary-action">
                            <a href="/login">Sign in to EQMS</a>
                        </Button>
                        <a className="landing-secondary-action" href="#features">
                            Explore the workflow
                        </a>
                    </div>
                </div>
            </section>

            <section id="overview" className="landing-intro" aria-labelledby="overview-title">
                <div>
                    <p className="landing-section-label">A workspace for academic assessment</p>
                    <h2 id="overview-title">Welcome to EQMS</h2>
                    <p>
                        EQMS brings question authoring, course outcomes, and examination-paper preparation into a
                        clearer academic workflow for the School of Computing.
                    </p>
                </div>
            </section>

            <section id="features" className="landing-features" aria-labelledby="features-title">
                <div className="landing-features-heading">
                    <p className="landing-section-label">Designed around the work</p>
                    <h2 id="features-title">From course setup to exam paper.</h2>
                </div>
                <div className="landing-feature-grid">
                    {features.map((feature, index) => (
                        <article
                            key={feature.title}
                            className={index === 0 ? 'landing-feature landing-feature-primary' : 'landing-feature'}
                        >
                            <span className="landing-feature-rule" aria-hidden="true" />
                            <h3>{feature.title}</h3>
                            <p>{feature.description}</p>
                        </article>
                    ))}
                </div>
            </section>
        </main>
    );
}
