<?php

namespace App\Http\Controllers;

use App\Models\Examination;
use App\Models\ExaminationRevision;
use App\Models\GeneratedArtifact;
use App\Models\RenderRequest;
use App\Models\TemplateDefinition;
use App\Models\TemplateVersion;
use App\Services\PaperPdfGenerationException;
use App\Services\PaperPdfGenerator;
use App\Services\PaperHtmlSanitizer;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AdminPaperController extends Controller
{
    public function index(Request $request): Response
    {
        $courseColumns = array_flip(\Illuminate\Support\Facades\Schema::getColumnListing('courses'));
        $courseCode = isset($courseColumns['code']) ? 'code' : 'course_code';
        $courseTitle = isset($courseColumns['title']) ? 'title' : 'course_name';

        $courses = DB::table('courses')
            ->orderBy($courseCode)
            ->get(['id', "{$courseCode} as code", "{$courseTitle} as title"])
            ->map(fn (object $course): array => [
                'id' => (int) $course->id,
                'code' => $course->code,
                'title' => $course->title,
            ]);

        $requestedCourseId = $request->integer('course_id');
        $selectedCourseId = $courses->contains('id', $requestedCourseId)
            ? $requestedCourseId
            : ($courses->first()['id'] ?? null);

        $questionQuery = DB::table('questions as q')
            ->join('question_revisions as qr', 'qr.id', '=', 'q.current_revision_id')
            ->join('courses as c', 'c.id', '=', 'q.course_id')
            ->join('users as u', 'u.id', '=', 'q.author_id')
            ->leftJoin('question_types as qt', 'qt.id', '=', 'qr.question_type_id')
            ->whereExists(fn ($query) => $query
                ->selectRaw('1')
                ->from('role_assignments as ra')
                ->join('roles as r', 'r.id', '=', 'ra.role_id')
                ->whereColumn('ra.user_id', 'q.author_id')
                ->where('r.name', 'lecturer'))
            ->orderBy("c.{$courseCode}")
            ->orderBy('qr.section')
            ->orderBy('qr.question_number')
            ->orderBy('q.id');
        if ($selectedCourseId !== null) {
            $questionQuery->where('q.course_id', $selectedCourseId);
        }

        $questions = $questionQuery->get([
                'q.id as question_id',
                'q.course_id',
                'q.status',
                'u.name as author',
                'qr.id as revision_id',
                'qr.prompt_text',
                'qr.default_marks',
                'qr.section',
                'qr.question_number',
                'qt.name as question_type',
                "c.{$courseCode} as course_code",
                "c.{$courseTitle} as course_title",
            ])
            ->map(fn (object $question): array => [
                'questionId' => (int) $question->question_id,
                'revisionId' => (int) $question->revision_id,
                'courseId' => (int) $question->course_id,
                'courseCode' => $question->course_code,
                'courseTitle' => $question->course_title,
                'status' => $question->status,
                'author' => $question->author,
                'promptHtml' => $question->prompt_text,
                'marks' => (float) $question->default_marks,
                'section' => $question->section,
                'questionNumber' => $question->question_number,
                'questionType' => $question->question_type,
            ]);

        $latestArtifacts = DB::table('generated_artifacts as ga')
            ->join('render_requests as rr', 'rr.id', '=', 'ga.render_request_id')
            ->where('rr.status', 'completed')
            ->select('rr.examination_revision_id')
            ->selectRaw('MAX(ga.id) as artifact_id')
            ->groupBy('rr.examination_revision_id');

        $papers = DB::table('examinations as e')
            ->join('courses as c', 'c.id', '=', 'e.course_id')
            ->leftJoin('examination_revisions as er', 'er.id', '=', 'e.current_revision_id')
            ->leftJoinSub($latestArtifacts, 'latest_artifact', 'latest_artifact.examination_revision_id', '=', 'er.id')
            ->leftJoin('generated_artifacts as ga', 'ga.id', '=', 'latest_artifact.artifact_id')
            ->latest('e.updated_at')
            ->get([
                'e.id',
                'e.title',
                'e.examination_session_label',
                'e.status',
                'er.total_marks',
                'ga.id as artifact_id',
                "c.{$courseCode} as course_code",
                "c.{$courseTitle} as course_title",
            ])
            ->map(fn (object $paper): array => [
                'id' => (int) $paper->id,
                'title' => $paper->title,
                'sessionLabel' => $paper->examination_session_label,
                'status' => $paper->status,
                'totalMarks' => (float) ($paper->total_marks ?? 0),
                'courseCode' => $paper->course_code,
                'courseTitle' => $paper->course_title,
                'pdfDownloadUrl' => $paper->artifact_id
                    ? "/admin/papers/artifacts/{$paper->artifact_id}/download"
                    : null,
            ]);

        return Inertia::render('Admin/Papers/Index', [
            'courses' => $courses,
            'selectedCourseId' => $selectedCourseId,
            'questions' => $questions,
            'papers' => $papers,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'course_id' => ['required', 'integer', 'exists:courses,id'],
            'title' => ['required', 'string', 'max:255'],
            'session_label' => ['nullable', 'string', 'max:100'],
            'duration_minutes' => ['nullable', 'integer', 'min:1', 'max:1440'],
            'instructions_text' => ['nullable', 'string', 'max:10000'],
            'examination_date' => ['nullable', 'date'],
            'examination_time' => ['nullable', 'date_format:H:i'],
            'venue' => ['nullable', 'string', 'max:255'],
            'paper_html' => ['required', 'string', 'max:2000000'],
            'question_revision_ids' => ['required', 'array', 'min:1', 'max:100'],
            'question_revision_ids.*' => ['required', 'integer', 'distinct', 'exists:question_revisions,id'],
        ]);
        $validated['paper_html'] = app(PaperHtmlSanitizer::class)->sanitize($validated['paper_html']);

        $paperId = DB::transaction(function () use ($request, $validated): int {
            $selectedRevisionIds = array_map('intval', $validated['question_revision_ids']);
            $questions = DB::table('questions')
                ->where('course_id', $validated['course_id'])
                ->whereIn('current_revision_id', $selectedRevisionIds)
                ->lockForUpdate()
                ->get(['id', 'current_revision_id']);

            $currentRevisionIds = $questions->pluck('current_revision_id')->map(fn ($id): int => (int) $id)->all();
            if (count($currentRevisionIds) !== count($selectedRevisionIds)
                || array_diff($selectedRevisionIds, $currentRevisionIds) !== []) {
                throw ValidationException::withMessages([
                    'question_revision_ids' => 'Choose current questions for the selected course.',
                ]);
            }

            $marksByRevision = DB::table('question_revisions')
                ->whereIn('id', $selectedRevisionIds)
                ->pluck('default_marks', 'id');
            $totalMarks = collect($selectedRevisionIds)
                ->sum(fn (int $revisionId): float => (float) $marksByRevision[$revisionId]);
            $timestamp = now();

            $examinationId = DB::table('examinations')->insertGetId([
                'course_id' => $validated['course_id'],
                'title' => $validated['title'],
                'examination_session_label' => $validated['session_label'] ?? null,
                'examination_date' => $validated['examination_date'] ?? null,
                'examination_time' => $validated['examination_time'] ?? null,
                'venue' => $validated['venue'] ?? null,
                'confidentiality_classification' => 'confidential',
                'creator_id' => $request->user()->id,
                'status' => 'draft',
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ]);

            $revisionId = DB::table('examination_revisions')->insertGetId([
                'examination_id' => $examinationId,
                'revision_number' => 1,
                'instructions_text' => $validated['instructions_text'] ?? null,
                'paper_html' => $validated['paper_html'],
                'duration_minutes' => $validated['duration_minutes'] ?? null,
                'total_marks' => $totalMarks,
                'created_by' => $request->user()->id,
                'change_summary' => 'Initial paper draft',
                'created_at' => $timestamp,
            ]);

            DB::table('examinations')
                ->where('id', $examinationId)
                ->update(['current_revision_id' => $revisionId]);

            $sectionId = DB::table('examination_sections')->insertGetId([
                'examination_revision_id' => $revisionId,
                'section_code' => 'A',
                'title' => 'Section A',
                'sequence_order' => 1,
                'section_marks' => $totalMarks,
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ]);

            foreach ($selectedRevisionIds as $index => $questionRevisionId) {
                DB::table('question_selections')->insert([
                    'examination_section_id' => $sectionId,
                    'question_revision_id' => $questionRevisionId,
                    'sequence_order' => $index + 1,
                    'allocated_marks_override' => null,
                    'created_at' => $timestamp,
                    'updated_at' => $timestamp,
                ]);
            }

            return $examinationId;
        });

        return $this->generatePaperPdf($paperId, $request);
    }

    public function generate(Request $request, int $paper): RedirectResponse
    {
        abort_unless(
            DB::table('examinations')->where('id', $paper)->where('creator_id', $request->user()->id)->exists(),
            404,
        );

        return $this->generatePaperPdf($paper, $request);
    }

    private function generatePaperPdf(int $paperId, Request $request): RedirectResponse
    {
        $paper = Examination::query()->with('currentRevision')->findOrFail($paperId);
        $revision = $paper->currentRevision;
        abort_if($revision === null, 409, 'The paper has no current revision to generate.');
        $templateDefinition = TemplateDefinition::firstOrCreate(
            ['code' => 'UUM-EXAM'],
            [
                'name' => 'UUM Examination Paper',
                'description' => 'Master LaTeX template for UUM examination papers.',
                'created_by' => $request->user()->id,
            ],
        );
        $templateVersion = TemplateVersion::firstOrCreate(
            [
                'template_definition_id' => $templateDefinition->id,
                'version_number' => 1,
            ],
            [
                'layout_settings_json' => ['template' => 'storage/app/templates/uum_template.tex'],
                'created_by' => $request->user()->id,
                'is_approved' => true,
                'created_at' => now(),
            ],
        );
        $templateVersion = $revision->template_version_id
            ? TemplateVersion::query()->findOrFail($revision->template_version_id)
            : $templateDefinition->versions()->orderByDesc('version_number')->firstOrFail();

        $renderRequest = RenderRequest::create([
            'examination_revision_id' => $revision->id,
            'template_version_id' => $templateVersion->id,
            'requested_by' => $request->user()->id,
            'request_type' => 'final_pdf',
            'status' => 'processing',
        ]);

        try {
            $artifactFile = app(PaperPdfGenerator::class)->generate($paper, 'question');
        } catch (PaperPdfGenerationException $exception) {
            $renderRequest->update([
                'status' => 'failed',
                'error_diagnostics' => Str::limit($exception->getMessage(), 60000),
            ]);
            Log::error('Examination PDF generation failed.', [
                'examination_id' => $paper->id,
                'render_request_id' => $renderRequest->id,
                'exception' => $exception,
            ]);

            return redirect()->route('admin.papers.show', $paper->id)
                ->with(
                    'error',
                    'The paper was saved, but PDF generation failed: '.Str::limit($exception->getMessage(), 250),
                );
        }

        GeneratedArtifact::create([
            'render_request_id' => $renderRequest->id,
            'file_path' => $artifactFile['path'],
            'disk' => $artifactFile['disk'],
            'mime_type' => 'application/pdf',
            'file_size_bytes' => $artifactFile['size'],
            'sha256_checksum' => $artifactFile['sha256'],
            'confidentiality_classification' => $paper->confidentiality_classification,
            'created_at' => now(),
        ]);
        $renderRequest->update(['status' => 'completed', 'error_diagnostics' => null]);
        $paper->update(['status' => 'generated']);

        return redirect()->route('admin.papers.index')
            ->with('success', 'Examination paper PDF generated successfully.');
    }

    public function downloadArtifact(Request $request, int $artifact)
    {
        $record = GeneratedArtifact::query()
            ->whereHas('renderRequest', fn ($query) => $query->where('status', 'completed'))
            ->findOrFail($artifact);
        $disk = Storage::disk($record->disk);
        abort_unless($disk->exists($record->file_path), 404);

        $filename = 'examination-paper-'.$record->id.'.pdf';
        $headers = [
            'Content-Type' => 'application/pdf',
            'Cache-Control' => 'private, no-store',
            'Content-Disposition' => ($request->boolean('inline') ? 'inline' : 'attachment').'; filename="'.$filename.'"',
        ];

        return response()->file($disk->path($record->file_path), $headers);
    }

    public function show(Request $request, int $paper): Response
    {
        $courseColumns = array_flip(\Illuminate\Support\Facades\Schema::getColumnListing('courses'));
        $courseCode = isset($courseColumns['code']) ? 'code' : 'course_code';
        $courseTitle = isset($courseColumns['title']) ? 'title' : 'course_name';

        $paperData = DB::table('examinations as e')
            ->join('courses as c', 'c.id', '=', 'e.course_id')
            ->join('examination_revisions as er', 'er.id', '=', 'e.current_revision_id')
            ->where('e.id', $paper)
            ->first([
                'e.id',
                'e.title',
                'e.examination_session_label',
                'e.examination_date',
                'e.examination_time',
                'e.venue',
                'e.status',
                'er.id as revision_id',
                'er.instructions_text',
                'er.paper_html',
                'er.duration_minutes',
                'er.total_marks',
                "c.{$courseCode} as course_code",
                "c.{$courseTitle} as course_title",
            ]);

        abort_if($paperData === null, 404);

        $artifact = DB::table('render_requests as rr')
            ->join('generated_artifacts as ga', 'ga.render_request_id', '=', 'rr.id')
            ->where('rr.examination_revision_id', $paperData->revision_id)
            ->where('rr.status', 'completed')
            ->latest('ga.id')
            ->value('ga.id');

        $sections = DB::table('examination_sections')
            ->where('examination_revision_id', $paperData->revision_id)
            ->orderBy('sequence_order')
            ->get()
            ->map(function (object $section): array {
                $questions = DB::table('question_selections as qs')
                    ->join('question_revisions as qr', 'qr.id', '=', 'qs.question_revision_id')
                    ->join('questions as q', 'q.id', '=', 'qr.question_id')
                    ->leftJoin('question_types as qt', 'qt.id', '=', 'qr.question_type_id')
                    ->where('qs.examination_section_id', $section->id)
                    ->orderBy('qs.sequence_order')
                    ->get([
                        'qs.id as selection_id',
                        'qs.sequence_order',
                        'qs.allocated_marks_override',
                        'qr.id as revision_id',
                        'qr.prompt_text',
                        'qr.default_marks',
                        'qr.section as source_section',
                        'qr.question_number',
                        'qt.name as question_type',
                        'q.id as question_id',
                    ])
                    ->map(fn (object $question): array => [
                        'id' => (int) $question->selection_id,
                        'revisionId' => (int) $question->revision_id,
                        'questionId' => (int) $question->question_id,
                        'number' => $question->question_number,
                        'sourceSection' => $question->source_section,
                        'questionType' => $question->question_type,
                        'promptHtml' => $question->prompt_text,
                        'marks' => (float) ($question->allocated_marks_override ?? $question->default_marks),
                    ]);

                return [
                    'code' => $section->section_code,
                    'title' => $section->title,
                    'instructions' => $section->instructions,
                    'marks' => (float) ($section->section_marks ?? $questions->sum('marks')),
                    'questions' => $questions,
                ];
            });

        return Inertia::render('Admin/Papers/Show', [
            'paper' => [
                'id' => (int) $paperData->id,
                'title' => $paperData->title,
                'sessionLabel' => $paperData->examination_session_label,
                'examDate' => $paperData->examination_date,
                'examTime' => $paperData->examination_time ? substr((string) $paperData->examination_time, 0, 5) : null,
                'venue' => $paperData->venue,
                'status' => $paperData->status,
                'courseCode' => $paperData->course_code,
                'courseTitle' => $paperData->course_title,
                'instructions' => $paperData->instructions_text,
                'durationMinutes' => $paperData->duration_minutes,
                'totalMarks' => (float) $paperData->total_marks,
                'contentHtml' => $paperData->paper_html,
                'pdfDownloadUrl' => $artifact
                    ? "/admin/papers/artifacts/{$artifact}/download"
                    : null,
                'pdfPreviewUrl' => $artifact
                    ? "/admin/papers/artifacts/{$artifact}/download?inline=1"
                    : null,
                'sections' => $sections,
            ],
            'flash' => ['error' => $request->session()->get('error')],
        ]);
    }
}
