<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\AdminCourseController;
use App\Http\Controllers\AdminDashboardController;
use App\Http\Controllers\AdminModeratorController;
use App\Http\Controllers\AdminTemplateController;
use App\Http\Controllers\LecturerQuestionController;
use App\Http\Controllers\AdminPaperController;
use App\Http\Controllers\LecturerAssignmentController;
use App\Http\Controllers\LecturerDashboardController;
use App\Http\Controllers\LecturerExamPaperController;
use App\Http\Controllers\ModeratorLecturerAssignmentController;
use App\Http\Controllers\ModeratorReviewController;
use App\Http\Controllers\WorkspaceNotificationController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', [AuthController::class, 'showLanding'])->name('home');
Route::get('/csrf-token', function (\Illuminate\Http\Request $request) {
    if ($request->boolean('preserve_flash')) {
        $request->session()->reflash();
    }

    return response()->json([
        'token' => $request->session()->token(),
        'version' => Inertia::getVersion(),
    ]);
})->name('frontend.csrf-token');

Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
Route::post('/login/switch-account', [AuthController::class, 'login'])
    ->name('login.switch-account');

Route::middleware('guest')->group(function () {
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
    Route::put('/settings/password', [AuthController::class, 'updatePassword'])
        ->name('account.password.update');
    Route::post('/workspace-notifications/{notificationId}/read', [WorkspaceNotificationController::class, 'markAsRead'])
        ->name('workspace-notifications.read');
    Route::post('/workspace-notifications/read-all', [WorkspaceNotificationController::class, 'markAllAsRead'])
        ->name('workspace-notifications.read-all');

    Route::get('/welcome', function () {
        return Inertia::render('Welcome');
    })->name('welcome');

    Route::middleware('role:admin')->get('/admin/dashboard', AdminDashboardController::class)
        ->name('admin.dashboard');

    Route::middleware('role:admin')->group(function () {
        Route::post('/admin/moderators/{user}/activate', [AdminModeratorController::class, 'activate'])
            ->whereNumber('user')
            ->name('admin.moderators.activate');
        Route::post('/admin/moderators/{user}/reject', [AdminModeratorController::class, 'reject'])
            ->whereNumber('user')
            ->name('admin.moderators.reject');
        Route::get('/admin/templates', [AdminTemplateController::class, 'index'])
            ->name('admin.templates.index');
        Route::get('/admin/templates/create', [AdminTemplateController::class, 'create'])
            ->name('admin.templates.create');
        Route::post('/admin/templates', [AdminTemplateController::class, 'store'])
            ->name('admin.templates.store');
        Route::post('/admin/templates/assets', [AdminTemplateController::class, 'uploadAsset'])
            ->name('admin.templates.assets.store');
        Route::get('/admin/templates/assets/{assetId}', [AdminTemplateController::class, 'asset'])
            ->where('assetId', '(?:uum-logo|[a-fA-F0-9-]{36})')
            ->name('admin.templates.assets.show');
        Route::post('/admin/templates/preview', [AdminTemplateController::class, 'preview'])
            ->name('admin.templates.preview');
        Route::get('/admin/templates/{template}/versions/{version}/preview', [AdminTemplateController::class, 'previewVersion'])
            ->whereNumber('template')
            ->whereNumber('version')
            ->name('admin.templates.versions.preview');
        Route::get('/admin/templates/{template}/logo', [AdminTemplateController::class, 'logo'])
            ->whereNumber('template')
            ->name('admin.templates.logo');
        Route::get('/admin/templates/{template}/versions/{version}/edit', [AdminTemplateController::class, 'editVersion'])
            ->whereNumber('template')
            ->whereNumber('version')
            ->name('admin.templates.versions.edit');
        Route::get('/admin/templates/{template}/edit', [AdminTemplateController::class, 'edit'])
            ->whereNumber('template')
            ->name('admin.templates.edit');
        Route::put('/admin/templates/{template}/versions/{version}', [AdminTemplateController::class, 'updateVersion'])
            ->whereNumber('template')
            ->whereNumber('version')
            ->name('admin.templates.versions.update');
        Route::put('/admin/templates/{template}', [AdminTemplateController::class, 'update'])
            ->whereNumber('template')
            ->name('admin.templates.update');
        Route::put('/admin/templates/{template}/versions/{version}/activate', [AdminTemplateController::class, 'activateVersion'])
            ->whereNumber('template')
            ->whereNumber('version')
            ->name('admin.templates.versions.activate');
        Route::delete('/admin/templates/{template}/versions/{version}', [AdminTemplateController::class, 'destroyVersion'])
            ->whereNumber('template')
            ->whereNumber('version')
            ->name('admin.templates.versions.destroy');
        Route::delete('/admin/templates/{template}', [AdminTemplateController::class, 'destroy'])
            ->whereNumber('template')
            ->name('admin.templates.destroy');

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
        Route::get('/admin/papers/artifacts/{artifact}/download', [AdminPaperController::class, 'downloadArtifact'])
            ->whereNumber('artifact')
            ->name('admin.papers.artifacts.download');
    });

    Route::middleware('role:lecturer')->group(function () {
        Route::get('/lecturer/dashboard', LecturerDashboardController::class)
            ->name('lecturer.dashboard');
        Route::get('/lecturer/assignments', fn () => redirect()->route('lecturer.dashboard'))
            ->name('lecturer.assignments.index');
        Route::post('/lecturer/assignments/{assignment}/start', [LecturerAssignmentController::class, 'start'])
            ->whereNumber('assignment')
            ->name('lecturer.assignments.start');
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
        Route::post('/lecturer/exam-papers/{paper}/submit-for-review', [LecturerExamPaperController::class, 'submitForReview'])
            ->whereNumber('paper')
            ->name('lecturer.exam-papers.submit-for-review');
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
        Route::post('/lecturer/questions/{question}/submit', [LecturerQuestionController::class, 'submitForModeration'])
            ->whereNumber('question')
            ->name('lecturer.questions.submit');
        Route::put('/lecturer/questions/{question}', [LecturerQuestionController::class, 'update'])
            ->name('lecturer.questions.update');
        Route::delete('/lecturer/questions/{question}', [LecturerQuestionController::class, 'destroy'])
            ->name('lecturer.questions.destroy');
    });

    Route::middleware('role:moderator')->group(function () {
        Route::get('/moderator/dashboard', [ModeratorReviewController::class, 'index'])
            ->name('moderator.dashboard');
        Route::get('/moderator/assignments', [ModeratorLecturerAssignmentController::class, 'index'])
            ->name('moderator.assignments.index');
        Route::post('/moderator/assignments', [ModeratorLecturerAssignmentController::class, 'store'])
            ->name('moderator.assignments.store');
        Route::get('/moderator/paper-reviews', [ModeratorReviewController::class, 'paperIndex'])
            ->name('moderator.paper-reviews.index');
        Route::post('/moderator/review-cases/{reviewCase}', [ModeratorReviewController::class, 'decide'])
            ->whereNumber('reviewCase')
            ->name('moderator.review-cases.decide');
        Route::get('/moderator/review-cases/{reviewCase}/artifact', [ModeratorReviewController::class, 'artifact'])
            ->whereNumber('reviewCase')
            ->name('moderator.review-cases.artifact');
    });
});
