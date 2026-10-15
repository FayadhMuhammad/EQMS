<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\AdminCourseController;
use App\Http\Controllers\AdminDashboardController;
use App\Http\Controllers\AdminTemplateController;
use App\Http\Controllers\LecturerQuestionController;
use App\Http\Controllers\AdminPaperController;
use App\Http\Controllers\LecturerExamPaperController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', [AuthController::class, 'showLanding'])->name('home');
Route::get('/csrf-token', fn (\Illuminate\Http\Request $request) => response()->json([
    'token' => $request->session()->token(),
    'version' => Inertia::getVersion(),
]))->name('frontend.csrf-token');

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login']);
    Route::get('/forgot-password', [AuthController::class, 'showForgotPassword'])
        ->name('password.request');
    Route::post('/forgot-password', [AuthController::class, 'sendPasswordResetLink'])
        ->name('password.email');
    Route::get('/reset-password/{token}', [AuthController::class, 'showResetPassword'])
        ->name('password.reset');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])
        ->name('password.update');
    Route::get('/auth/google/redirect', [AuthController::class, 'redirectToGoogle'])
        ->name('auth.google.redirect');
    Route::get('/auth/google/register', [AuthController::class, 'redirectToGoogleRegistration'])
        ->name('auth.google.register');
    Route::get('/auth/google/callback', [AuthController::class, 'handleGoogleCallback'])
        ->name('auth.google.callback');

    Route::get('/register', [AuthController::class, 'showRegister'])->name('register');
    Route::post('/register', [AuthController::class, 'register']);
});

Route::middleware(['auth', 'active', \App\Http\Middleware\PreventAuthenticatedPageCache::class])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    Route::get('/welcome', function () {
        return Inertia::render('Welcome');
    })->name('welcome');

    Route::middleware('role:admin')->get('/admin/dashboard', AdminDashboardController::class)
        ->name('admin.dashboard');

    Route::middleware('role:admin')->group(function () {
        Route::get('/admin/templates', [AdminTemplateController::class, 'index'])
            ->name('admin.templates.index');
        Route::get('/admin/templates/create', [AdminTemplateController::class, 'create'])
            ->name('admin.templates.create');
        Route::post('/admin/templates', [AdminTemplateController::class, 'store'])
            ->name('admin.templates.store');
        Route::post('/admin/templates/preview', [AdminTemplateController::class, 'preview'])
            ->name('admin.templates.preview');
        Route::get('/admin/templates/{template}/logo', [AdminTemplateController::class, 'logo'])
            ->whereNumber('template')
            ->name('admin.templates.logo');
        Route::get('/admin/templates/{template}/edit', [AdminTemplateController::class, 'edit'])
            ->whereNumber('template')
            ->name('admin.templates.edit');
        Route::put('/admin/templates/{template}', [AdminTemplateController::class, 'update'])
            ->whereNumber('template')
            ->name('admin.templates.update');

        // TEMPORARY Batch 1A, delete after Batch 1
        Route::get('/dev/pdf-sample', function () {
            abort_unless(app()->environment('local'), 404);

            try {
                $tex = file_get_contents(resource_path('latex/uum_exam_sample.tex'));
                if ($tex === false) {
                    throw new \RuntimeException('Unable to read the sample LaTeX file.');
                }

                $logoPath = storage_path('app/templates/uum_logo.png');
                $assets = is_file($logoPath) ? ['logo.png' => $logoPath] : [];
                $pdf = app(\App\Services\LatexCompilerService::class)->compile($tex, $assets);

                return response($pdf, 200, [
                    'Content-Type' => 'application/pdf',
                    'Content-Disposition' => 'inline; filename="sample.pdf"',
                    'Cache-Control' => 'no-store',
                ]);
            } catch (\RuntimeException $exception) {
                return response($exception->getMessage(), 422, [
                    'Content-Type' => 'text/plain; charset=UTF-8',
                ]);
            }
        });

        // TEMPORARY Batch 1B
        Route::get('/dev/html-latex', function (\App\Services\HtmlToLatexService $converter) {
            abort_unless(app()->environment('local'), 404);

            $tests = [
                '<p>R&D costs 50% of budget_total & #1 priority</p>',
                '<p>He said “hello” – it’s ½ done…</p>',
                '<p class="MsoNormal" style="margin:0cm"><span style="font-family:Calibri">Explain <b>MVC</b></span>&nbsp;now</p>',
                '<ul><li>One</li><li>Two<ul><li>Nested</li></ul></li></ul>',
                '<p>H<sub>2</sub>O and x<sup>2</sup></p>',
                "<p>Use <code>user_id</code> and <code>'student'</code> in SQL</p>",
                "<pre>CREATE TABLE user (\n  user_id BIGINT,\n  name VARCHAR(10) DEFAULT 'x'\n);</pre>",
                "<pre>├── controller\n│   └── UserController.java\n└── ConfPlusApplication.java</pre>",
                '<pre>\end{lstlisting} \input{/etc/passwd}</pre>',
                '<p>Big-O is $O(n \log n)$ and $\frac{a}{b}$</p>',
                '<p>Bad $\input{secret}$ and $\write18{x}$ math</p>',
                '<p>Odd dollars $5 and $10 and $</p>',
                '<p>$\foo + 1$ is unknown</p>',
                '<script>alert(1)</script><p>OK <table><tr><td>cell</td></tr></table></p><p>unclosed <b>bold',
            ];

            $converted = array_map(
                static fn (string $input): string => $converter->convert($input),
                $tests,
            );

            if (request()->boolean('pdf')) {
                $tex = <<<'LATEX'
\documentclass[12pt,a4paper]{article}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{textcomp}
\usepackage[scaled=0.92]{helvet}
\renewcommand{\familydefault}{\sfdefault}
\usepackage{courier}
\usepackage{enumitem}
\usepackage{listings}
\lstset{basicstyle=\ttfamily\small,frame=single,breaklines=true,columns=fixed,keepspaces=true,showstringspaces=false,upquote=true}
\begin{document}
LATEX;
                foreach ($converted as $index => $output) {
                    $tex .= "\n% T".($index + 1)."\n".$output."\n\\par\\bigskip\n";
                }
                $tex .= "\n\\end{document}\n";

                try {
                    $pdf = app(\App\Services\LatexCompilerService::class)->compile($tex);

                    return response($pdf, 200, [
                        'Content-Type' => 'application/pdf',
                        'Content-Disposition' => 'inline; filename="html-latex-diagnostics.pdf"',
                        'Cache-Control' => 'no-store',
                    ]);
                } catch (\RuntimeException $exception) {
                    return response($exception->getMessage(), 422, [
                        'Content-Type' => 'text/plain; charset=UTF-8',
                        'X-Content-Type-Options' => 'nosniff',
                    ]);
                }
            }

            $report = '';
            foreach ($tests as $index => $input) {
                $report .= 'INPUT T'.($index + 1).":\n".$input
                    ."\n\nLATEX T".($index + 1).":\n".$converted[$index]."\n\n";
            }

            return response($report, 200, [
                'Content-Type' => 'text/plain; charset=UTF-8',
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'no-store',
            ]);
        });

        Route::get('/admin/courses', [AdminCourseController::class, 'index'])
            ->name('admin.courses.index');
        Route::post('/admin/courses', [AdminCourseController::class, 'store'])
            ->name('admin.courses.store');
        Route::delete('/admin/courses/{courseId}', [AdminCourseController::class, 'destroy'])
            ->whereNumber('courseId')
            ->name('admin.courses.destroy');
        Route::post('/admin/courses/{courseId}/topics', [AdminCourseController::class, 'storeTopic'])
            ->whereNumber('courseId')
            ->name('admin.courses.topics.store');
        Route::delete('/admin/courses/{courseId}/topics/{topicId}', [AdminCourseController::class, 'destroyTopic'])
            ->whereNumber(['courseId', 'topicId'])
            ->name('admin.courses.topics.destroy');
        Route::post('/admin/courses/{courseId}/clos', [AdminCourseController::class, 'storeClo'])
            ->whereNumber('courseId')
            ->name('admin.courses.clos.store');
        Route::delete('/admin/courses/{courseId}/clos/{cloId}', [AdminCourseController::class, 'destroyClo'])
            ->whereNumber(['courseId', 'cloId'])
            ->name('admin.courses.clos.destroy');
        Route::get('/admin/papers', [AdminPaperController::class, 'index'])
            ->name('admin.papers.index');
        Route::post('/admin/papers', [AdminPaperController::class, 'store'])
            ->name('admin.papers.store');
        Route::get('/admin/papers/{paper}', [AdminPaperController::class, 'show'])
            ->whereNumber('paper')
            ->name('admin.papers.show');
        Route::post('/admin/papers/{paper}/generate', [AdminPaperController::class, 'generate'])
            ->whereNumber('paper')
            ->name('admin.papers.generate');
        Route::get('/admin/papers/artifacts/{artifact}/download', [AdminPaperController::class, 'downloadArtifact'])
            ->whereNumber('artifact')
            ->name('admin.papers.artifacts.download');
    });

    Route::middleware('role:lecturer')->group(function () {
        Route::get('/lecturer/exam-papers', [LecturerExamPaperController::class, 'index'])
            ->name('lecturer.exam-papers.index');
        Route::get('/lecturer/exam-papers/create', [LecturerExamPaperController::class, 'create'])
            ->name('lecturer.exam-papers.create');
        Route::post('/lecturer/exam-papers', [LecturerExamPaperController::class, 'store'])
            ->name('lecturer.exam-papers.store');
        Route::get('/lecturer/exam-papers/course/{course}/questions', [LecturerExamPaperController::class, 'questionBank'])
            ->whereNumber('course')
            ->name('lecturer.exam-papers.question-bank');
        Route::post('/lecturer/exam-papers/{paper}/generate', [LecturerExamPaperController::class, 'generate'])
            ->whereNumber('paper')
            ->name('lecturer.exam-papers.generate');
        Route::get('/lecturer/exam-papers/{paper}/generate', [LecturerExamPaperController::class, 'generatePage'])
            ->whereNumber('paper')
            ->name('lecturer.exam-papers.generate-page');
        Route::get('/lecturer/exam-papers/{paper}/artifacts/{artifact}/download', [LecturerExamPaperController::class, 'downloadArtifact'])
            ->whereNumber('paper')
            ->whereNumber('artifact')
            ->name('lecturer.exam-papers.artifacts.download');
        Route::get('/lecturer/exam-papers/{paper}/edit', [LecturerExamPaperController::class, 'edit'])
            ->whereNumber('paper')
            ->name('lecturer.exam-papers.edit');
        Route::put('/lecturer/exam-papers/{paper}', [LecturerExamPaperController::class, 'update'])
            ->whereNumber('paper')
            ->name('lecturer.exam-papers.update');
        Route::delete('/lecturer/exam-papers/{paper}', [LecturerExamPaperController::class, 'destroy'])
            ->whereNumber('paper')
            ->name('lecturer.exam-papers.destroy');

        Route::get('/lecturer/examinations/create', fn () => redirect()->route('lecturer.questions.create'))
            ->name('lecturer.examinations.create');
        Route::post('/lecturer/examinations', [\App\Http\Controllers\LecturerExaminationController::class, 'store'])
            ->name('lecturer.examinations.store');
        Route::post('/lecturer/questions/drafts', [\App\Http\Controllers\LecturerExaminationController::class, 'storeQuestionDrafts'])
            ->name('lecturer.questions.drafts.store');
        Route::get('/lecturer/question-images/{question}/{filename}', [\App\Http\Controllers\LecturerQuestionImageController::class, 'show'])
            ->whereNumber('question')
            ->name('lecturer.question-images.show');
        Route::get('/lecturer/dashboard', fn () => redirect()->route('lecturer.questions.index'))
            ->name('lecturer.dashboard');
        Route::get('/lecturer/questions', [LecturerQuestionController::class, 'index'])
            ->name('lecturer.questions.index');
        Route::get('/lecturer/questions/create', [\App\Http\Controllers\LecturerExaminationController::class, 'create'])
            ->name('lecturer.questions.create');
        Route::get('/lecturer/questions/{question}/edit', [\App\Http\Controllers\LecturerExaminationController::class, 'editQuestion'])
            ->name('lecturer.questions.edit');
        Route::put('/lecturer/questions/{question}/draft', [\App\Http\Controllers\LecturerExaminationController::class, 'updateQuestionDraft'])
            ->name('lecturer.questions.drafts.update');
        Route::get('/lecturer/questions/{question}', [LecturerQuestionController::class, 'show'])
            ->name('lecturer.questions.show');
        Route::post('/lecturer/questions', [LecturerQuestionController::class, 'store'])
            ->name('lecturer.questions.store');
        Route::put('/lecturer/questions/{question}', [LecturerQuestionController::class, 'update'])
            ->name('lecturer.questions.update');
        Route::delete('/lecturer/questions/{question}', [LecturerQuestionController::class, 'destroy'])
            ->name('lecturer.questions.destroy');
    });

    Route::middleware('role:moderator')->get('/moderator/dashboard', function () {
        return response()->json(['message' => 'Moderator dashboard access granted.']);
    })->name('moderator.dashboard');
});
