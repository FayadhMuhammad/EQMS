<?php

namespace App\Http\Controllers;

use App\Models\Examination;
use App\Models\GeneratedArtifact;
use App\Models\LecturerAssignment;
use App\Models\Question;
use App\Models\ReviewCase;
use App\Services\ModerationService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ModeratorReviewController extends Controller
{
    public function index(Request $request): Response
    {
        $cases = ReviewCase::query()
            ->where('case_type', 'question_revision')
            ->whereIn('status', ['pending', 'in_review'])
            ->with([
                'targetQuestionRevision.question.course',
                'targetQuestionRevision.question.author',
                'targetQuestionRevision.questionType',
                'targetQuestionRevision.topics',
                'targetQuestionRevision.clos',
                'targetQuestionRevision.parts',
                'targetQuestionRevision.options',
            ])
            ->orderBy('created_at')
            ->get()
            ->map(function (ReviewCase $case): ?array {
                $revision = $case->targetQuestionRevision;
                $question = $revision?->question;
                if (! $revision || ! $question || $question->status === 'deleted') {
                    return null;
                }

                return [
                    'id' => $case->id,
                    'status' => $case->status,
                    'submittedAt' => $case->created_at?->toISOString(),
                    'question' => [
                        'id' => $question->id,
                        'revisionId' => $revision->id,
                        'revisionNumber' => $revision->revision_number,
                        'prompt' => $revision->prompt_text,
                        'suggestedAnswer' => $revision->suggested_answer,
                        'markingScheme' => $revision->marking_scheme,
                        'marks' => (float) $revision->default_marks,
                        'difficulty' => $revision->difficulty_level,
                        'questionType' => $revision->questionType?->name ?? 'Uncategorized',
                        'courseCode' => $question->course?->code ?? $question->course?->course_code ?? 'Course unavailable',
                        'courseName' => $question->course?->title ?? $question->course?->course_name ?? 'Course unavailable',
                        'lecturer' => $question->author?->name ?? 'Lecturer unavailable',
                        'topics' => $revision->topics->pluck('name')->values(),
                        'clos' => $revision->clos->pluck('code')->values(),
                        'parts' => $revision->parts->map(fn ($part): array => [
                            'prompt' => $part->prompt_text,
                            'marks' => (float) $part->marks,
                            'suggestedAnswer' => $part->suggested_answer,
                        ])->values(),
                        'options' => $revision->options->map(fn ($option): array => [
                            'text' => $option->option_text,
                            'isCorrect' => (bool) $option->is_correct,
                        ])->values(),
                    ],
                ];
            })
            ->filter()
            ->values();

        return Inertia::render('Moderator/ReviewQueue', [
            'reviewCases' => $cases,
            'flash' => [
                'success' => $request->session()->get('success'),
                'error' => $request->session()->get('error'),
            ],
        ]);
    }

    public function paperIndex(Request $request): Response
    {
        $cases = ReviewCase::query()
            ->where('case_type', 'examination_revision')
            ->whereIn('status', ['pending', 'in_review'])
            ->with([
                'targetExaminationRevision.examination.course',
                'targetExaminationRevision.examination.creator',
            ])
            ->orderBy('created_at')
            ->get()
            ->map(function (ReviewCase $case): ?array {
                $revision = $case->targetExaminationRevision;
                $examination = $revision?->examination;
                if (! $revision || ! $examination) {
                    return null;
                }

                return [
                    'id' => $case->id,
                    'status' => $case->status,
                    'submittedAt' => $case->created_at?->toISOString(),
                    'paper' => [
                        'title' => $examination->title,
                        'revisionNumber' => $revision->revision_number,
                        'courseCode' => $examination->course?->code ?? $examination->course?->course_code ?? 'Course unavailable',
                        'courseName' => $examination->course?->title ?? $examination->course?->course_name ?? 'Course unavailable',
                        'lecturer' => $examination->creator?->name ?? 'Lecturer unavailable',
                        'pdfUrl' => '/api/laravel/moderator/review-cases/'.$case->id.'/artifact',
                    ],
                ];
            })
            ->filter()
            ->values();

        return Inertia::render('Moderator/PaperReviewQueue', [
            'reviewCases' => $cases,
            'flash' => [
                'success' => $request->session()->get('success'),
                'error' => $request->session()->get('error'),
            ],
        ]);
    }

    public function artifact(ReviewCase $reviewCase): BinaryFileResponse
    {
        abort_unless(
            $reviewCase->case_type === 'examination_revision'
                && in_array($reviewCase->status, ['pending', 'in_review'], true),
            404,
        );

        $revision = $reviewCase->targetExaminationRevision()->firstOrFail();
        $artifact = GeneratedArtifact::query()
            ->whereHas('renderRequest', fn ($query) => $query
                ->where('examination_revision_id', $revision->id)
                ->where('request_type', 'final_pdf')
                ->where('status', 'completed'))
            ->latest('id')
            ->firstOrFail();
        $disk = Storage::disk($artifact->disk);
        abort_unless($disk->exists($artifact->file_path), 404);

        return response()->file($disk->path($artifact->file_path), [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="examination-paper-'.$revision->examination_id.'.pdf"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function decide(Request $request, ReviewCase $reviewCase, ModerationService $moderation): RedirectResponse
    {
        $validated = $request->validate([
            'decision' => ['required', Rule::in(['approved', 'revision_requested', 'rejected'])],
            'feedback' => ['required', 'string', 'min:3', 'max:5000'],
            'annotations' => ['sometimes', 'array', 'max:100'],
            'annotations.*.page' => ['required', 'integer', 'min:1'],
            'annotations.*.selectedText' => ['required', 'string', 'max:2000'],
            'annotations.*.comment' => ['sometimes', 'nullable', 'string', 'min:3', 'max:2000'],
            'annotations.*.color' => ['sometimes', 'string', Rule::in(['yellow', 'green', 'blue', 'pink'])],
            'annotations.*.rects' => ['required', 'array', 'min:1', 'max:40'],
            'annotations.*.rects.*.x' => ['required', 'numeric', 'between:0,1'],
            'annotations.*.rects.*.y' => ['required', 'numeric', 'between:0,1'],
            'annotations.*.rects.*.width' => ['required', 'numeric', 'between:0,1'],
            'annotations.*.rects.*.height' => ['required', 'numeric', 'between:0,1'],
        ]);

        DB::transaction(function () use ($request, $reviewCase, $validated, $moderation): void {
            $case = ReviewCase::query()->lockForUpdate()->findOrFail($reviewCase->id);
            abort_unless(in_array($case->status, ['pending', 'in_review'], true), 404);
            if ($case->case_type === 'question_revision') {
                $revision = $case->targetQuestionRevision()->lockForUpdate()->firstOrFail();
                $question = Question::query()->lockForUpdate()->findOrFail($revision->question_id);
                $previousStatus = $question->status;
                $question->update(['status' => $validated['decision']]);
                $targetType = 'question';
                $targetId = (int) $question->id;
            } elseif ($case->case_type === 'examination_revision') {
                $revision = $case->targetExaminationRevision()->lockForUpdate()->firstOrFail();
                $examination = Examination::query()->lockForUpdate()->findOrFail($revision->examination_id);
                $previousStatus = $examination->status;
                $examination->update(['status' => $validated['decision']]);
                LecturerAssignment::query()
                    ->where('examination_id', $examination->id)
                    ->update([
                        'status' => match ($validated['decision']) {
                            'approved' => 'completed',
                            'revision_requested' => 'revision_requested',
                            default => 'rejected',
                        },
                    ]);
                $targetType = 'examination';
                $targetId = (int) $examination->id;
            } else {
                abort(404);
            }
            $moderation->recordDecision(
                $case,
                (int) $request->user()->id,
                $validated['decision'],
                $validated['feedback'],
                false,
                $case->case_type === 'examination_revision' ? ($validated['annotations'] ?? []) : [],
            );
            $moderation->recordStateTransition(
                $targetType,
                $targetId,
                $previousStatus,
                $validated['decision'],
                (int) $request->user()->id,
                $validated['feedback'],
            );
        });

        return redirect()->route(
            $reviewCase->case_type === 'examination_revision'
                ? 'moderator.paper-reviews.index'
                : 'moderator.dashboard',
        )
            ->with('success', 'Moderation decision recorded.');
    }
}
