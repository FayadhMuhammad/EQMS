<?php

namespace App\Http\Controllers;

use App\Models\Course;
use App\Models\Examination;
use App\Models\ExaminationRevision;
use App\Models\ExaminationSection;
use App\Models\GeneratedArtifact;
use App\Models\LecturerAssignment;
use App\Models\Question;
use App\Models\QuestionRevision;
use App\Models\RenderRequest;
use App\Models\ReviewCase;
use App\Models\TemplateDefinition;
use App\Models\TemplateVersion;
use App\Services\ExaminationService;
use App\Services\ModerationService;
use App\Services\PaperPdfGenerationException;
use App\Services\PaperPdfGenerator;
use App\Services\PaperQuestionMetrics;
use App\Services\TemplateLayoutSettings;
use App\Services\TemplateService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class LecturerExamPaperController extends Controller
{
    public function index(Request $request): Response
    {
        $courseColumns = $this->courseColumns();
        $papers = Examination::query()
            ->with(['course', 'currentRevision'])
            ->where('creator_id', $request->user()->id)
            ->latest('updated_at')
            ->get();
        $latestArtifacts = GeneratedArtifact::query()
            ->with('renderRequest.examinationRevision')
            ->whereHas('renderRequest', fn (Builder $query) => $query
                ->where('status', 'completed')
                ->where('request_type', 'final_pdf')
                ->whereHas('examinationRevision', fn (Builder $revisionQuery) => $revisionQuery
                    ->whereIn('examination_id', $papers->pluck('id'))))
            ->latest('id')
            ->get()
            ->unique(fn (GeneratedArtifact $artifact): int => (int) $artifact->renderRequest->examinationRevision->examination_id)
            ->keyBy(fn (GeneratedArtifact $artifact): int => (int) $artifact->renderRequest->examinationRevision->examination_id);
        $reviewCasesByRevision = ReviewCase::query()
            ->with(['decisions' => fn ($query) => $query
                ->where('is_private_note', false)
                ->latest('created_at')])
            ->whereIn('target_examination_revision_id', $latestArtifacts
                ->map(fn (GeneratedArtifact $artifact): int => (int) $artifact->renderRequest->examination_revision_id)
                ->unique())
            ->get()
            ->keyBy('target_examination_revision_id');
        $paperRows = $papers
            ->map(function (Examination $paper) use ($courseColumns): array {
                $meta = is_array($paper->currentRevision?->paper_meta) ? $paper->currentRevision->paper_meta : [];

                return [
                    'id' => $paper->id,
                    'title' => $paper->title,
                    'status' => $paper->status,
                    'currentRevisionId' => (int) ($paper->current_revision_id ?? 0),
                    'date' => $paper->examination_date,
                    'courseCode' => $paper->course
                        ? $paper->course->getAttribute($courseColumns['code'])
                        : null,
                    'semesterName' => $this->normalizeSemesterCode(
                        (string) ($meta['semester_name'] ?? ''),
                        (string) ($meta['session'] ?? ''),
                    ),
                    'session' => (string) ($meta['session'] ?? ''),
                    'generatedSemesterName' => '',
                    'generatedSession' => '',
                    'totalMarks' => (float) ($paper->currentRevision?->total_marks ?? 0),
                    'updatedAt' => $paper->updated_at?->toISOString(),
                    'downloadUrl' => null,
                ];
            });
        $paperRows = $paperRows->map(function (array $row) use ($latestArtifacts, $reviewCasesByRevision): array {
            $artifact = $latestArtifacts->get($row['id']);
            if ($artifact) {
                $revision = $artifact->renderRequest?->examinationRevision;
                $meta = is_array($revision?->paper_meta) ? $revision->paper_meta : [];
                $row['generatedSession'] = trim((string) ($meta['session'] ?? ''));
                $row['generatedSemesterName'] = $this->normalizeSemesterCode(
                    (string) ($meta['semester_name'] ?? ''),
                    $row['generatedSession'],
                );
                $row['downloadUrl'] = route('lecturer.exam-papers.artifacts.download', [
                    'paper' => $row['id'],
                    'artifact' => $artifact->id,
                    'inline' => 0,
                ]);
                $reviewCase = $reviewCasesByRevision->get($revision?->id);
                $reviewDecision = $reviewCase?->status === 'completed'
                    ? $reviewCase->decisions->first()
                    : null;
                $row['reviewStatus'] = $reviewDecision?->decision ?? $reviewCase?->status;
                $row['hasReviewNotes'] = $reviewDecision !== null
                    && (filled($reviewDecision->feedback_comments) || ! empty($reviewDecision->annotations));
                $row['canSubmitForReview'] = $revision !== null
                    && (int) $revision->id === (int) $row['currentRevisionId']
                    && $reviewCase === null
                    && $row['status'] === 'generated';
            } else {
                $row['reviewStatus'] = null;
                $row['hasReviewNotes'] = false;
                $row['canSubmitForReview'] = false;
            }

            unset($row['currentRevisionId']);

            return $row;
        });

        return Inertia::render('Lecturer/ExamPapers/Index', ['papers' => $paperRows]);
    }

    public function create(Request $request, TemplateService $templateService): Response
    {
        $courses = $this->courses();
        $assignment = null;
        if ($request->filled('assignment')) {
            $assignment = LecturerAssignment::query()
                ->where('lecturer_id', $request->user()->id)
                ->with('course')
                ->findOrFail((int) $request->query('assignment'));
            abort_unless(in_array($assignment->status, ['assigned', 'in_progress'], true), 409);
            $courses = $courses
                ->where('id', $assignment->course_id)
                ->values();
            abort_if($courses->isEmpty(), 404);
        }
        $templates = $this->templates($templateService);
        $defaultCourseId = $assignment?->course_id ?? Question::query()
            ->where('author_id', $request->user()->id)
            ->where('status', '!=', 'deleted')
            ->whereNotNull('current_revision_id')
            ->whereIn('course_id', $courses->pluck('id'))
            ->orderBy('course_id')
            ->value('course_id');
        $defaultCourseId ??= Question::query()
            ->readableBy($request->user())
            ->whereNotNull('current_revision_id')
            ->whereIn('course_id', $courses->pluck('id'))
            ->orderBy('course_id')
            ->value('course_id') ?? $courses->first()['id'] ?? null;
        $defaultCourseId = $defaultCourseId === null ? '' : (int) $defaultCourseId;

        return Inertia::render('Lecturer/ExamPapers/Edit', [
            'paper' => null,
            'review' => null,
            'assignment' => $assignment ? $this->assignmentPayload($assignment) : null,
            'initialState' => [
                'details' => [
                    'courseId' => $defaultCourseId,
                    'examType' => $assignment?->exam_type ?? 'FINAL EXAMINATION',
                    'semesterName' => '',
                    'session' => '',
                    'venue' => '',
                    'date' => '',
                    'startTime' => '',
                    'durationMinutes' => '150',
                    'answerInSpace' => true,
                    'templateDefinitionId' => $templates->first()['id'] ?? '',
                ],
                'sections' => [[
                    'key' => 'section-1',
                    'title' => 'STRUCTURED QUESTIONS',
                    'instructions' => 'Answer ALL questions in the space provided.',
                    'questions' => [],
                ]],
            ],
            'courses' => $courses,
            'templates' => $templates,
            'pickerQuestions' => $this->pickerQuestions($request, (int) $defaultCourseId),
            'csrfToken' => $request->session()->token(),
        ]);
    }

    public function questionBank(Request $request, int $course): JsonResponse
    {
        abort_unless(Course::query()->whereKey($course)->exists(), 404);

        return response()->json([
            'questions' => $this->pickerQuestions($request, $course),
        ]);
    }

    public function store(
        Request $request,
        ExaminationService $examinations,
        PaperQuestionMetrics $metrics,
        TemplateService $templateService,
    ): RedirectResponse
    {
        $validated = $this->validatePaper($request);
        $this->validateReadableSelections($request, $validated);

        $paper = DB::transaction(function () use ($request, $validated, $examinations, $metrics, $templateService): Examination {
            $details = $validated['details'];
            $assignment = isset($validated['assignmentId'])
                ? LecturerAssignment::query()
                    ->where('lecturer_id', $request->user()->id)
                    ->lockForUpdate()
                    ->findOrFail($validated['assignmentId'])
                : null;
            if ($assignment) {
                abort_if($assignment->examination_id !== null, 409);
                $this->validateAssignmentPaperDetails($assignment, $details);
                abort_unless(in_array($assignment->status, ['assigned', 'in_progress'], true), 409);
            }
            $course = Course::query()->findOrFail($details['courseId']);
            $paperMeta = $this->paperMeta($details, $templateService);
            $paper = $examinations->createExamination(
                [
                    'course_id' => $course->id,
                    'title' => $this->paperTitle($course, $details['examType']),
                    'examination_date' => $details['date'],
                    'examination_time' => $details['startTime'],
                    'venue' => $details['venue'] ?? null,
                    'creator_id' => $request->user()->id,
                    'status' => 'draft',
                ],
                [
                    'duration_minutes' => $details['durationMinutes'],
                    'template_version_id' => $paperMeta['template_version_id'],
                    'paper_meta' => $paperMeta,
                    'created_by' => $request->user()->id,
                    'change_summary' => 'Initial lecturer paper draft',
                ],
            );

            $this->replaceStructure($paper->currentRevision, $validated['sections'], $metrics, $examinations);
            if ($assignment) {
                $assignment->update([
                    'examination_id' => $paper->id,
                    'status' => 'in_progress',
                ]);
            }

            return $paper->fresh();
        });

        return redirect()->route('lecturer.exam-papers.edit', $paper->id)
            ->with('success', 'Examination paper saved.');
    }

    public function edit(
        Request $request,
        int $paper,
        PaperQuestionMetrics $metrics,
        TemplateService $templateService,
    ): Response
    {
        $exam = $this->ownedPaper($request, $paper);
        $revision = $exam->revisions()->orderByDesc('revision_number')->firstOrFail();
        $exam->load('course');
        $assignment = LecturerAssignment::query()
            ->where('lecturer_id', $request->user()->id)
            ->where('examination_id', $exam->id)
            ->with('course')
            ->first();
        $generatedPdfs = GeneratedArtifact::query()
            ->with('renderRequest.examinationRevision')
            ->whereHas('renderRequest', fn (Builder $query) => $query
                ->where('status', 'completed')
                ->whereHas('examinationRevision', fn (Builder $revisionQuery) => $revisionQuery
                    ->where('examination_id', $exam->id)))
            ->latest('id')
            ->get()
            ->map(function (GeneratedArtifact $artifact) use ($exam): array {
                $renderRequest = $artifact->renderRequest;
                $revision = $renderRequest->examinationRevision;
                $meta = is_array($revision->paper_meta) ? $revision->paper_meta : [];

                return [
                    'revisionNumber' => $revision->revision_number,
                    'createdAt' => $artifact->created_at?->toISOString(),
                    'templateVersionId' => (int) $renderRequest->template_version_id,
                    'semesterName' => $this->normalizeSemesterCode(
                        (string) ($meta['semester_name'] ?? ''),
                        (string) ($meta['session'] ?? ''),
                    ),
                    'session' => trim((string) ($meta['session'] ?? '')),
                    'url' => route('lecturer.exam-papers.artifacts.download', [
                        'paper' => $exam->id,
                        'artifact' => $artifact->id,
                        'inline' => 1,
                    ]),
                    'downloadUrl' => route('lecturer.exam-papers.artifacts.download', [
                        'paper' => $exam->id,
                        'artifact' => $artifact->id,
                        'inline' => 0,
                    ]),
                ];
            })
            ->values();
        $latestPdf = $generatedPdfs->firstWhere('revisionNumber', $revision->revision_number);
        $reviewCase = ReviewCase::query()
            ->where('case_type', 'examination_revision')
            ->where('status', 'completed')
            ->whereHas('targetExaminationRevision', fn (Builder $query) => $query->where('examination_id', $exam->id))
            ->whereHas('decisions', fn (Builder $query) => $query->where('is_private_note', false))
            ->with([
                'targetExaminationRevision',
                'decisions' => fn ($query) => $query
                    ->where('is_private_note', false)
                    ->latest('created_at'),
            ])
            ->latest('updated_at')
            ->first();
        $reviewDecision = $reviewCase?->decisions->first();
        $reviewRevision = $reviewCase?->targetExaminationRevision;
        $reviewPdf = $reviewRevision
            ? $generatedPdfs->firstWhere('revisionNumber', (int) $reviewRevision->revision_number)
            : null;
        $review = $reviewDecision && $reviewRevision ? [
            'status' => $reviewDecision->decision,
            'revisionNumber' => (int) $reviewRevision->revision_number,
            'feedback' => $reviewDecision->feedback_comments,
            'annotations' => $reviewDecision->annotations ?? [],
            'pdfUrl' => $reviewPdf['url'] ?? null,
        ] : null;

        return Inertia::render('Lecturer/ExamPapers/Edit', [
            'paper' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'status' => $exam->status,
                'revisionNumber' => $revision->revision_number,
                'latestPdfUrl' => $latestPdf['url'] ?? null,
                'latestPdfDownloadUrl' => $latestPdf['downloadUrl'] ?? null,
            ],
            'review' => $review,
            'assignment' => $assignment ? $this->assignmentPayload($assignment) : null,
            'initialState' => $this->stateFor($exam, $revision, $metrics),
            'courses' => $this->courses(),
            'generatedPdfs' => $generatedPdfs,
            'templates' => $this->templates(
                $templateService,
                $this->paperTemplateDefinitionId($revision),
                $latestPdf['templateVersionId'] ?? null,
            ),
            'pickerQuestions' => $this->pickerQuestions($request, (int) $exam->course_id),
            'csrfToken' => $request->session()->token(),
        ]);
    }

    public function generate(Request $request, int $paper, PaperPdfGenerator $generator)
    {
        $exam = $this->ownedPaper($request, $paper);
        abort_unless($exam->status !== 'pending_review', 409, 'This paper cannot be regenerated while it is under review.');

        try {
            $artifactFile = $generator->generate($exam, 'question');
        } catch (PaperPdfGenerationException $exception) {
            Log::error('Lecturer examination PDF generation failed.', [
                'examination_id' => $exam->id,
                'user_id' => $request->user()->id,
                'exception' => $exception,
            ]);

            if ($request->expectsJson()) {
                return response()->json([
                    'message' => 'The paper is saved, but PDF generation failed: '.Str::limit($exception->getMessage(), 250),
                ], 422);
            }

            return redirect()->route('lecturer.exam-papers.edit', $exam->id)
                ->with('error', 'The paper is saved, but PDF generation failed: '.Str::limit($exception->getMessage(), 250));
        }

        try {
            $artifact = DB::transaction(function () use ($request, $exam, $artifactFile): GeneratedArtifact {
                $revision = ExaminationRevision::query()
                    ->lockForUpdate()
                    ->findOrFail($artifactFile['revision_id']);
                $paperMeta = is_array($revision->paper_meta) ? $revision->paper_meta : [];
                if ($paperMeta !== []) {
                    $paperMeta['template_version_id'] = $artifactFile['template_version_id'];
                    $revision->paper_meta = $paperMeta;
                }
                $revision->template_version_id = $artifactFile['template_version_id'];
                $revision->save();

                $renderRequest = RenderRequest::create([
                    'examination_revision_id' => $artifactFile['revision_id'],
                    'template_version_id' => $artifactFile['template_version_id'],
                    'requested_by' => $request->user()->id,
                    'request_type' => 'final_pdf',
                    'status' => 'completed',
                ]);
                $createdArtifact = GeneratedArtifact::create([
                    'render_request_id' => $renderRequest->id,
                    'file_path' => $artifactFile['path'],
                    'disk' => $artifactFile['disk'],
                    'mime_type' => 'application/pdf',
                    'file_size_bytes' => $artifactFile['size'],
                    'sha256_checksum' => $artifactFile['sha256'],
                    'confidentiality_classification' => $exam->confidentiality_classification ?? 'confidential',
                    'created_at' => now(),
                ]);
                $exam->update(['status' => 'generated']);

                return $createdArtifact;
            });
        } catch (\Throwable $exception) {
            if (! Storage::disk($artifactFile['disk'])->delete($artifactFile['path'])) {
                Log::error('Failed to remove an unregistered examination PDF artifact.', [
                    'examination_id' => $exam->id,
                    'path' => $artifactFile['path'],
                    'exception' => $exception,
                ]);
            }

            throw $exception;
        }

        if ($request->expectsJson()) {
            return response()->json([
                'previewUrl' => route('lecturer.exam-papers.artifacts.download', [
                    'paper' => $exam->id,
                    'artifact' => $artifact->id,
                    'inline' => 1,
                ]),
                'downloadUrl' => route('lecturer.exam-papers.artifacts.download', [
                    'paper' => $exam->id,
                    'artifact' => $artifact->id,
                    'inline' => 0,
                ]),
            ]);
        }

        return response()->file(Storage::disk($artifactFile['disk'])->path($artifactFile['path']), [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="examination-paper-'.$exam->id.'.pdf"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function generatePage(Request $request, int $paper): RedirectResponse
    {
        $exam = $this->ownedPaper($request, $paper);

        return redirect()->route('lecturer.exam-papers.edit', $exam->id);
    }

    public function downloadArtifact(Request $request, int $paper, int $artifact)
    {
        $exam = $this->ownedPaper($request, $paper);
        $record = GeneratedArtifact::query()
            ->whereHas('renderRequest', fn (Builder $query) => $query
                ->where('status', 'completed')
                ->whereHas('examinationRevision', fn (Builder $revisionQuery) => $revisionQuery
                    ->where('examination_id', $exam->id)))
            ->findOrFail($artifact);
        $disk = Storage::disk($record->disk);
        abort_unless($disk->exists($record->file_path), 404);

        return response()->file($disk->path($record->file_path), [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => ($request->boolean('inline', true) ? 'inline' : 'attachment')
                .'; filename="examination-paper-'.$exam->id.'.pdf"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function submitForReview(
        Request $request,
        int $paper,
        ModerationService $moderation,
    ): RedirectResponse {
        $exam = $this->ownedPaper($request, $paper);

        DB::transaction(function () use ($exam, $moderation): void {
            $exam = Examination::query()->lockForUpdate()->findOrFail($exam->id);
            $revision = $exam->revisions()->orderByDesc('revision_number')->lockForUpdate()->firstOrFail();
            if ($exam->status === 'pending_review') {
                throw ValidationException::withMessages([
                    'paper' => 'This paper is already awaiting moderator review.',
                ]);
            }

            if (ReviewCase::query()
                ->where('target_examination_revision_id', $revision->id)
                ->exists()) {
                throw ValidationException::withMessages([
                    'paper' => 'This paper revision has already been submitted for review. Create a new revision to submit it again.',
                ]);
            }

            $finalPdf = GeneratedArtifact::query()
                ->whereHas('renderRequest', fn (Builder $query) => $query
                    ->where('examination_revision_id', $revision->id)
                    ->where('request_type', 'final_pdf')
                    ->where('status', 'completed'))
                ->latest('id')
                ->first();

            if (
                $exam->status !== 'generated'
                || ! $finalPdf
                || ! Storage::disk($finalPdf->disk)->exists($finalPdf->file_path)
            ) {
                throw ValidationException::withMessages([
                    'paper' => 'Generate a PDF for the latest paper revision before submitting it for review.',
                ]);
            }

            $moderation->createExaminationReviewCase($revision);
            $exam->update(['status' => 'pending_review']);
            LecturerAssignment::query()
                ->where('examination_id', $exam->id)
                ->update(['status' => 'submitted']);
        });

        return redirect()->route('lecturer.exam-papers.index')
            ->with('success', 'Examination paper submitted for moderation.');
    }

    public function update(
        Request $request,
        int $paper,
        ExaminationService $examinations,
        PaperQuestionMetrics $metrics,
        TemplateService $templateService,
    ): RedirectResponse {
        $exam = $this->ownedPaper($request, $paper);
        if ($exam->status === 'pending_review') {
            throw ValidationException::withMessages([
                'paper' => 'This paper cannot be edited while it is under review.',
            ]);
        }
        $validated = $this->validatePaper($request);
        $this->validateReadableSelections($request, $validated);
        $assignment = LecturerAssignment::query()
            ->where('lecturer_id', $request->user()->id)
            ->where('examination_id', $exam->id)
            ->first();
        if ($assignment) {
            abort_unless((int) ($validated['assignmentId'] ?? 0) === (int) $assignment->id, 404);
            $this->validateAssignmentPaperDetails($assignment, $validated['details']);
        } elseif (isset($validated['assignmentId'])) {
            abort(404);
        }
        $hasQuestions = collect($validated['sections'])
            ->sum(fn (array $section): int => count($section['questions'])) > 0;
        if ($hasQuestions && (int) $validated['details']['courseId'] !== (int) $exam->course_id) {
            throw ValidationException::withMessages([
                'details.courseId' => 'The course cannot be changed after questions have been added.',
            ]);
        }

        DB::transaction(function () use ($request, $exam, $validated, $examinations, $metrics, $templateService): void {
            $details = $validated['details'];
            $course = Course::query()->findOrFail($details['courseId']);
            $exam->update([
                'course_id' => $course->id,
                'title' => $this->paperTitle($course, $details['examType']),
                'examination_date' => $details['date'],
                'examination_time' => $details['startTime'],
                'venue' => $details['venue'] ?? null,
            ]);

            $revision = $exam->revisions()->orderByDesc('revision_number')->firstOrFail();
            $existingMeta = is_array($revision->paper_meta) ? $revision->paper_meta : [];
            if (! isset($existingMeta['template_definition_id']) && $revision->template_version_id !== null) {
                $existingVersion = TemplateVersion::query()->find($revision->template_version_id);
                if ($existingVersion) {
                    $existingMeta['template_definition_id'] = (int) $existingVersion->template_definition_id;
                    $existingMeta['template_version_id'] = (int) $existingVersion->id;
                }
            }
            if (
                isset($existingMeta['template_definition_id'])
                && (int) $existingMeta['template_definition_id'] === (int) $details['templateDefinitionId']
                && empty($existingMeta['template_version_id'])
            ) {
                $renderedVersionId = $revision->renderRequests()
                    ->where('status', 'completed')
                    ->where('request_type', 'final_pdf')
                    ->latest('id')
                    ->value('template_version_id');
                if ($renderedVersionId !== null) {
                    $existingMeta['template_version_id'] = (int) $renderedVersionId;
                }
            }
            $revisionData = [
                'duration_minutes' => $details['durationMinutes'],
                'paper_meta' => $this->paperMeta($details, $templateService, $existingMeta),
                'created_by' => $request->user()->id,
                'change_summary' => 'Lecturer updated paper details and structure',
            ];
            $revisionData['template_version_id'] = $revisionData['paper_meta']['template_version_id'];

            if ($exam->status !== 'draft') {
                $revision = $examinations->createRevision($exam, $revisionData);
                $exam->update(['status' => 'draft']);
            } else {
                $revision->update([
                    'duration_minutes' => $revisionData['duration_minutes'],
                    'template_version_id' => $revisionData['template_version_id'],
                    'paper_meta' => $revisionData['paper_meta'],
                ]);
            }

            $this->replaceStructure($revision, $validated['sections'], $metrics, $examinations);
        });

        return redirect()->route('lecturer.exam-papers.edit', $exam->id)->with('success', 'Examination paper saved.');
    }

    public function destroy(Request $request, int $paper): RedirectResponse|JsonResponse
    {
        $exam = $this->ownedPaper($request, $paper);
        $revisionIds = $exam->revisions()->pluck('id');
        if (ReviewCase::query()->whereIn('target_examination_revision_id', $revisionIds)->exists()) {
            throw ValidationException::withMessages([
                'paper' => 'This paper cannot be deleted because it has been submitted for review.',
            ]);
        }
        $artifacts = GeneratedArtifact::query()
            ->whereHas('renderRequest', fn (Builder $query) => $query->whereIn('examination_revision_id', $revisionIds))
            ->get(['id', 'render_request_id', 'file_path', 'disk']);
        $renderRequestIds = DB::table('render_requests')
            ->whereIn('examination_revision_id', $revisionIds)
            ->pluck('id');

        DB::transaction(function () use ($exam, $revisionIds, $artifacts, $renderRequestIds): void {
            foreach ($artifacts as $artifact) {
                Storage::disk($artifact->disk)->delete($artifact->file_path);
            }
            GeneratedArtifact::query()->whereKey($artifacts->modelKeys())->delete();
            DB::table('render_requests')->whereIn('id', $renderRequestIds)->delete();
            DB::table('examination_sections')
                ->whereIn('examination_revision_id', $revisionIds)
                ->delete();
            LecturerAssignment::query()
                ->where('examination_id', $exam->id)
                ->update([
                    'examination_id' => null,
                    'status' => 'assigned',
                ]);
            $exam->revisions()->delete();
            $exam->delete();
        });

        if ($request->expectsJson()) {
            return response()->json(['message' => 'Examination paper deleted.']);
        }

        return redirect()->route('lecturer.exam-papers.index')->with('success', 'Examination paper deleted.');
    }

    private function ownedPaper(Request $request, int $paper): Examination
    {
        $exam = Examination::query()->findOrFail($paper);
        abort_unless((int) $exam->creator_id === (int) $request->user()->id, 403);

        return $exam;
    }

    private function normalizeSemesterCode(string $semesterName, string $session): string
    {
        $semesterName = strtoupper(trim($semesterName));
        if (preg_match('/^A\d{3}$/', $semesterName) === 1) {
            return $semesterName;
        }

        $semesterNumber = match (true) {
            str_contains($semesterName, 'FIRST SEMESTER'), preg_match('/^SEMESTER\s*1\b/', $semesterName) === 1 => 1,
            str_contains($semesterName, 'SECOND SEMESTER'), preg_match('/^SEMESTER\s*2\b/', $semesterName) === 1 => 2,
            default => null,
        };
        if ($semesterNumber === null || preg_match('/^(\d{4})\/(\d{4})$/', trim($session), $sessionMatch) !== 1
            || (int) $sessionMatch[2] !== (int) $sessionMatch[1] + 1) {
            return '';
        }

        return 'A'.substr($sessionMatch[1], -2).$semesterNumber;
    }

    private function validatePaper(Request $request): array
    {
        $validated = $request->validate([
            'assignmentId' => ['sometimes', 'integer', 'exists:lecturer_assignments,id'],
            'details.courseId' => ['required', 'integer', 'exists:courses,id'],
            'details.examType' => ['required', 'string', 'max:100'],
            'details.semesterName' => ['nullable', 'string', 'max:100'],
            'details.session' => ['nullable', 'string', 'max:100'],
            'details.venue' => ['nullable', 'string', 'max:255'],
            'details.date' => ['required', 'date_format:Y-m-d'],
            'details.startTime' => ['required', 'date_format:H:i'],
            'details.durationMinutes' => ['required', 'integer', 'min:1', 'max:1440'],
            'details.answerInSpace' => ['required', 'boolean'],
            'details.templateDefinitionId' => ['required', 'integer', 'exists:template_definitions,id'],
            'sections' => ['required', 'array', 'min:1', 'max:6'],
            'sections.*.title' => ['required', 'string', 'max:255'],
            'sections.*.instructions' => ['nullable', 'string', 'max:10000'],
            'sections.*.questions' => ['required', 'array'],
            'sections.*.questions.*.questionRevisionId' => ['required', 'integer', 'distinct', 'exists:question_revisions,id'],
        ]);
        $validated['sections'] = array_map(
            fn (array $section): array => [...$section, 'title' => mb_strtoupper($section['title'])],
            $validated['sections'],
        );

        $semesterName = trim((string) ($validated['details']['semesterName'] ?? ''));
        if (preg_match('/^A\d{3}$/', $semesterName) === 1) {
            $sessionMatch = [];
            $validSession = preg_match('/^(\d{4})\/(\d{4})$/', trim((string) ($validated['details']['session'] ?? '')), $sessionMatch) === 1
                && (int) $sessionMatch[2] === (int) $sessionMatch[1] + 1;
            $expectedSemesterPrefix = $validSession ? 'A'.substr($sessionMatch[1], -2) : '';
            if (! $validSession || ! in_array($semesterName, [$expectedSemesterPrefix.'1', $expectedSemesterPrefix.'2'], true)) {
                throw ValidationException::withMessages([
                    'details.semesterName' => 'Select a semester code that matches the academic session.',
                ]);
            }
        }

        $count = collect($validated['sections'])->sum(fn (array $section): int => count($section['questions']));
        if ($count > 60) {
            throw ValidationException::withMessages([
                'sections' => 'An examination paper can contain at most 60 questions.',
            ]);
        }

        return $validated;
    }

    private function validateReadableSelections(Request $request, array $validated): void
    {
        $revisionIds = collect($validated['sections'])
            ->flatMap(fn (array $section): array => array_column($section['questions'], 'questionRevisionId'))
            ->map(fn ($id): int => (int) $id);
        $revisionCount = $revisionIds->count();
        if ($revisionIds->unique()->count() !== $revisionCount) {
            throw ValidationException::withMessages([
                'sections' => 'A question can only appear once in a paper.',
            ]);
        }
        if ($revisionCount === 0) {
            return;
        }

        $questions = Question::query()
            ->readableBy($request->user())
            ->where('course_id', $validated['details']['courseId'])
            ->whereHas('revisions', fn (Builder $query) => $query->whereIn('id', $revisionIds))
            ->with(['revisions' => fn ($query) => $query->whereIn('id', $revisionIds)])
            ->get(['id']);
        $actualRevisionIds = $questions->flatMap(fn (Question $question) => $question->revisions->pluck('id'))
            ->map(fn ($id): int => (int) $id);

        if ($actualRevisionIds->count() !== $revisionCount || $actualRevisionIds->diff($revisionIds)->isNotEmpty()) {
            throw ValidationException::withMessages([
                'sections' => 'Every question must be current, belong to the selected course, and be readable by you.',
            ]);
        }
        if ($questions->pluck('id')->unique()->count() !== $revisionCount) {
            throw ValidationException::withMessages([
                'sections' => 'A question can only appear once in a paper.',
            ]);
        }
    }

    private function paperMeta(
        array $details,
        TemplateService $templateService,
        array $existingMeta = [],
    ): array
    {
        $definitionId = (int) $details['templateDefinitionId'];
        $pinnedVersionId = isset($existingMeta['template_definition_id'])
            && (int) $existingMeta['template_definition_id'] === $definitionId
            ? (int) ($existingMeta['template_version_id'] ?? 0)
            : 0;

        return [
            'exam_type' => $details['examType'],
            'semester_name' => $details['semesterName'] ?? null,
            'session' => $details['session'] ?? null,
            'answer_in_space' => (bool) $details['answerInSpace'],
            'template_definition_id' => $definitionId,
            'template_version_id' => $this->templateVersionId($definitionId, $templateService, $pinnedVersionId),
        ];
    }

    private function templateVersionId(
        int $definitionId,
        TemplateService $templateService,
        int $pinnedVersionId = 0,
    ): int
    {
        $definition = TemplateDefinition::query()->find($definitionId);
        $version = $definition
            ? $templateService->getActiveVersion($definition)
                ?? ($pinnedVersionId > 0
                    ? TemplateVersion::query()
                        ->whereKey($pinnedVersionId)
                        ->where('template_definition_id', $definitionId)
                        ->first()
                    : null)
                ?? $templateService->getMostUsedVersion($definition)
            : null;

        if (! $version) {
            throw ValidationException::withMessages([
                'details.templateDefinitionId' => 'The selected template has no active version.',
            ]);
        }

        return (int) $version->id;
    }

    private function paperTitle(Course $course, string $examType): string
    {
        $column = Schema::hasColumn('courses', 'code') ? 'code' : 'course_code';

        return trim($course->getAttribute($column).' '.$examType);
    }

    /**
     * @return array<string, mixed>
     */
    private function assignmentPayload(LecturerAssignment $assignment): array
    {
        $columns = $this->courseColumns();

        return [
            'id' => $assignment->id,
            'title' => $assignment->title,
            'courseCode' => $assignment->course?->getAttribute($columns['code']),
            'courseTitle' => $assignment->course?->getAttribute($columns['title']),
            'examType' => $assignment->exam_type,
            'instructions' => $assignment->instructions,
            'dueAt' => $assignment->due_at?->format('Y-m-d'),
        ];
    }

    /**
     * @param array<string, mixed> $details
     */
    private function validateAssignmentPaperDetails(LecturerAssignment $assignment, array $details): void
    {
        $errors = [];
        if ((int) $details['courseId'] !== (int) $assignment->course_id) {
            $errors['details.courseId'] = 'The course is fixed by this assignment.';
        }
        if (mb_strtoupper(trim((string) $details['examType'])) !== mb_strtoupper(trim($assignment->exam_type))) {
            $errors['details.examType'] = 'The exam type is fixed by this assignment.';
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function courses(): Collection
    {
        $columns = $this->courseColumns();

        return Course::query()
            ->orderBy($columns['code'])
            ->get(['id', $columns['code'], $columns['title']])
            ->map(fn (Course $course): array => [
                'id' => $course->id,
                'code' => $course->getAttribute($columns['code']),
                'title' => $course->getAttribute($columns['title']),
            ]);
    }

    private function courseColumns(): array
    {
        return [
            'code' => Schema::hasColumn('courses', 'code') ? 'code' : 'course_code',
            'title' => Schema::hasColumn('courses', 'title') ? 'title' : 'course_name',
        ];
    }

    private function templates(
        TemplateService $templateService,
        ?int $preserveDefinitionId = null,
        ?int $preserveVersionId = null,
    ): Collection
    {
        return TemplateDefinition::query()
            ->with(['versions' => fn ($query) => $query->orderByDesc('version_number')])
            ->where(function ($query) use ($preserveDefinitionId): void {
                $query->whereHas('versions', fn ($versions) => $versions->where('is_approved', true));
                if ($preserveDefinitionId !== null) {
                    $query->orWhere('id', $preserveDefinitionId);
                }
            })
            ->orderBy('name')
            ->get()
            ->map(function (TemplateDefinition $template) use (
                $templateService,
                $preserveDefinitionId,
                $preserveVersionId,
            ): array {
                $currentVersion = $template->versions->firstWhere('is_approved', true);
                $version = $currentVersion;
                if ($version === null && $template->id === $preserveDefinitionId && $preserveVersionId !== null) {
                    $version = $template->versions->firstWhere('id', $preserveVersionId);
                }
                $version ??= $templateService->getMostUsedVersion($template);
                $version ??= $template->versions->first();
                $settings = is_array($version?->layout_settings_json) ? $version->layout_settings_json : [];
                $settings = app(TemplateLayoutSettings::class)->normalize($settings);
                $pageSettings = $settings['page'];
                $questionSettings = $settings['questions'];

                return [
                    'id' => $template->id,
                    'name' => $template->name,
                    'isCurrent' => $currentVersion !== null,
                    'versionNumber' => $version?->version_number,
                    'answerSpacePerMark' => (float) ($pageSettings['answerSpacePerMark'] ?? $pageSettings['answer_space_per_mark'] ?? 2.5),
                    'minAnswerSpace' => (float) $questionSettings['minAnswerSpaceCm'],
                ];
            })
            ->sortBy(fn (array $template): string => ($template['isCurrent'] ? '0' : '1').$template['name'])
            ->values();
    }

    private function paperTemplateDefinitionId(ExaminationRevision $revision): ?int
    {
        $meta = is_array($revision->paper_meta) ? $revision->paper_meta : [];
        if (isset($meta['template_definition_id'])) {
            return (int) $meta['template_definition_id'];
        }

        if ($revision->template_version_id === null) {
            return null;
        }

        $definitionId = TemplateVersion::query()
            ->whereKey($revision->template_version_id)
            ->value('template_definition_id');

        return $definitionId === null ? null : (int) $definitionId;
    }

    private function pickerQuestions(Request $request, int $courseId): Collection
    {
        if ($courseId <= 0) {
            return collect();
        }

        return Question::query()
            ->readableBy($request->user())
            ->where('course_id', $courseId)
            ->where('status', 'approved')
            ->whereNotNull('current_revision_id')
            ->with([
                'currentRevision.topics:id,name',
                'currentRevision.clos:id,code',
                'currentRevision.questionType:id,name',
            ])
            ->orderByDesc('updated_at')
            ->get()
            ->map(fn (Question $question): array => $this->questionData($question->currentRevision, $question->id));
    }

    private function questionData(?QuestionRevision $revision, int $questionId): array
    {
        if ($revision === null) {
            return [];
        }

        $metrics = app(PaperQuestionMetrics::class)->calculate($revision);

        return [
            'questionId' => $questionId,
            'questionRevisionId' => $revision->id,
            'promptHtml' => $revision->prompt_text,
            'questionTypeLabel' => $revision->questionType
                ? (Str::contains(Str::lower($revision->questionType->name), ['multiple', 'mcq']) ? 'Multiple Choice' : 'Structured Question')
                : null,
            'defaultMarks' => (float) $revision->default_marks,
            'marks' => $metrics['marks'],
            'partCount' => $metrics['partCount'],
            'partMarks' => $metrics['partMarks'],
            'partAnswerSpacesCm' => array_column($metrics['parts'], 'answerSpaceCm'),
            'answerSpaceCm' => $metrics['answerSpaceCm'],
            'level' => $revision->difficulty_level,
            'topicNames' => $revision->topics->pluck('name')->values(),
            'cloCodes' => $revision->clos->pluck('code')->values(),
            'topicLabel' => $revision->topics->pluck('name')->implode(', '),
            'levelLabel' => $revision->difficulty_level,
        ];
    }

    private function stateFor(Examination $exam, ExaminationRevision $revision, PaperQuestionMetrics $metrics): array
    {
        $meta = $revision->paper_meta ?? [];
        $sections = $revision->sections()
            ->with([
                'questionSelections.questionRevision.topics:id,name',
                'questionSelections.questionRevision.clos:id,code',
            ])
            ->orderBy('sequence_order')
            ->get()
            ->map(function (ExaminationSection $section) use ($metrics): array {
                return [
                    'key' => 'section-'.$section->id,
                    'title' => $section->title ?? '',
                    'instructions' => $section->instructions ?? '',
                    'questions' => $section->questionSelections
                        ->sortBy('sequence_order')
                        ->map(function ($selection) use ($metrics): array {
                            $questionRevision = $selection->questionRevision;
                            $questionMetrics = $metrics->calculate($questionRevision);

                            return [
                                'questionId' => (int) $questionRevision->question_id,
                                'questionRevisionId' => (int) $questionRevision->id,
                                'promptHtml' => $questionRevision->prompt_text,
                                'defaultMarks' => (float) $questionRevision->default_marks,
                                'marks' => $questionMetrics['marks'],
                                'partCount' => $questionMetrics['partCount'],
                                'partMarks' => $questionMetrics['partMarks'],
                                'partAnswerSpacesCm' => array_column($questionMetrics['parts'], 'answerSpaceCm'),
                                'answerSpaceCm' => $questionMetrics['answerSpaceCm'],
                                'level' => $questionRevision->difficulty_level,
                                'topicNames' => $questionRevision->topics->pluck('name')->values(),
                                'cloCodes' => $questionRevision->clos->pluck('code')->values(),
                            ];
                        })
                        ->values(),
                ];
            })
            ->values();

        if ($sections->isEmpty()) {
            $sections->push([
                'key' => 'section-new-1',
                'title' => 'STRUCTURED QUESTIONS',
                'instructions' => 'Answer ALL questions in the space provided.',
                'questions' => [],
            ]);
        }

        $date = $exam->getRawOriginal('examination_date');
        $templateDefinitionId = $this->paperTemplateDefinitionId($revision);

        return [
            'details' => [
                'courseId' => (int) $exam->course_id,
                'examType' => (string) ($meta['exam_type'] ?? ''),
                'semesterName' => $this->normalizeSemesterCode(
                    (string) ($meta['semester_name'] ?? ''),
                    (string) ($meta['session'] ?? ''),
                ),
                'session' => (string) ($meta['session'] ?? ''),
                'venue' => (string) ($exam->venue ?? ''),
                'date' => $date ? substr((string) $date, 0, 10) : '',
                'startTime' => $exam->examination_time ? substr((string) $exam->examination_time, 0, 5) : '',
                'durationMinutes' => (string) ($revision->duration_minutes ?? ''),
                'answerInSpace' => (bool) ($meta['answer_in_space'] ?? true),
                'templateDefinitionId' => $templateDefinitionId === null ? '' : (string) $templateDefinitionId,
            ],
            'sections' => $sections,
        ];
    }

    private function replaceStructure(
        ExaminationRevision $revision,
        array $sections,
        PaperQuestionMetrics $metrics,
        ExaminationService $examinations,
    ): void {
        $revision->sections()->delete();
        $totalMarks = 0.0;

        foreach (array_values($sections) as $sectionIndex => $sectionData) {
            $section = $examinations->addSection($revision, [
                'section_code' => (string) ($sectionIndex + 1),
                'title' => $sectionData['title'],
                'instructions' => $sectionData['instructions'] ?? null,
                'sequence_order' => $sectionIndex + 1,
            ]);
            $sectionMarks = 0.0;

            foreach ($sectionData['questions'] as $questionData) {
                $questionRevision = QuestionRevision::query()->findOrFail($questionData['questionRevisionId']);
                $sectionMarks += $metrics->calculate($questionRevision)['marks'];
                $examinations->addQuestionSelection($section, $questionRevision);
            }

            $section->update(['section_marks' => $sectionMarks]);
            $totalMarks += $sectionMarks;
        }

        $revision->update(['total_marks' => $totalMarks]);
    }
}
