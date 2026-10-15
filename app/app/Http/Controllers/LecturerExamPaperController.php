<?php

namespace App\Http\Controllers;

use App\Models\Course;
use App\Models\Examination;
use App\Models\ExaminationRevision;
use App\Models\ExaminationSection;
use App\Models\GeneratedArtifact;
use App\Models\Question;
use App\Models\QuestionRevision;
use App\Models\RenderRequest;
use App\Models\TemplateDefinition;
use App\Services\ExaminationService;
use App\Services\PaperPdfGenerationException;
use App\Services\PaperPdfGenerator;
use App\Services\PaperQuestionMetrics;
use App\Services\TemplateLayoutSettings;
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
            ->get()
            ->map(fn (Examination $paper): array => [
                'id' => $paper->id,
                'title' => $paper->title,
                'status' => $paper->status,
                'date' => $paper->examination_date,
                'courseCode' => $paper->course
                    ? $paper->course->getAttribute($courseColumns['code'])
                    : null,
                'totalMarks' => (float) ($paper->currentRevision?->total_marks ?? 0),
                'updatedAt' => $paper->updated_at?->toISOString(),
            ]);

        return Inertia::render('Lecturer/ExamPapers/Index', ['papers' => $papers]);
    }

    public function create(Request $request): Response
    {
        $courses = $this->courses();
        $templates = $this->templates();
        $defaultCourseId = Question::query()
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
            'initialState' => [
                'details' => [
                    'courseId' => $defaultCourseId,
                    'examType' => 'FINAL EXAMINATION',
                    'semesterName' => 'FIRST SEMESTER',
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
                    'title' => 'Structured Questions',
                    'instructions' => 'Answer ALL questions in the space provided.',
                    'questions' => [],
                ]],
            ],
            'courses' => $courses,
            'templates' => $templates,
            'pickerQuestions' => $this->pickerQuestions($request, (int) $defaultCourseId),
            'csrfToken' => $request->session()->token(),
            'generatedPdfs' => [],
        ]);
    }

    public function questionBank(Request $request, int $course): JsonResponse
    {
        abort_unless(Course::query()->whereKey($course)->exists(), 404);

        return response()->json([
            'questions' => $this->pickerQuestions($request, $course),
        ]);
    }

    public function store(Request $request, ExaminationService $examinations, PaperQuestionMetrics $metrics): RedirectResponse
    {
        $validated = $this->validatePaper($request);
        $this->validateReadableSelections($request, $validated);

        $paper = DB::transaction(function () use ($request, $validated, $examinations, $metrics): Examination {
            $details = $validated['details'];
            $course = Course::query()->findOrFail($details['courseId']);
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
                    'paper_meta' => $this->paperMeta($details),
                    'created_by' => $request->user()->id,
                    'change_summary' => 'Initial lecturer paper draft',
                ],
            );

            $this->replaceStructure($paper->currentRevision, $validated['sections'], $metrics, $examinations);

            return $paper->fresh();
        });

        return redirect()->route('lecturer.exam-papers.edit', $paper->id)
            ->with('success', 'Examination paper saved.');
    }

    public function edit(Request $request, int $paper, PaperQuestionMetrics $metrics): Response
    {
        $exam = $this->ownedPaper($request, $paper);
        $revision = $exam->revisions()->orderByDesc('revision_number')->firstOrFail();
        $exam->load('course');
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

                return [
                    'revisionNumber' => $revision->revision_number,
                    'createdAt' => $artifact->created_at?->toISOString(),
                    'url' => route('lecturer.exam-papers.artifacts.download', [
                        'paper' => $exam->id,
                        'artifact' => $artifact->id,
                        'inline' => 1,
                    ]),
                ];
            })
            ->values();
        $latestPdf = $generatedPdfs->firstWhere('revisionNumber', $revision->revision_number);

        return Inertia::render('Lecturer/ExamPapers/Edit', [
            'paper' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'status' => $exam->status,
                'revisionNumber' => $revision->revision_number,
                'latestPdfUrl' => $latestPdf['url'] ?? null,
            ],
            'initialState' => $this->stateFor($exam, $revision, $metrics),
            'courses' => $this->courses(),
            'templates' => $this->templates(),
            'pickerQuestions' => $this->pickerQuestions($request, (int) $exam->course_id),
            'csrfToken' => $request->session()->token(),
            'generatedPdfs' => $generatedPdfs,
        ]);
    }

    public function generate(Request $request, int $paper, PaperPdfGenerator $generator)
    {
        $exam = $this->ownedPaper($request, $paper);

        try {
            $artifactFile = $generator->generate($exam, 'question');
        } catch (PaperPdfGenerationException $exception) {
            Log::error('Lecturer examination PDF generation failed.', [
                'examination_id' => $exam->id,
                'user_id' => $request->user()->id,
                'exception' => $exception,
            ]);

            return redirect()->route('lecturer.exam-papers.edit', $exam->id)
                ->with('error', 'The paper is saved, but PDF generation failed: '.Str::limit($exception->getMessage(), 250));
        }

        try {
            DB::transaction(function () use ($request, $exam, $artifactFile): void {
                $renderRequest = RenderRequest::create([
                    'examination_revision_id' => $artifactFile['revision_id'],
                    'template_version_id' => $artifactFile['template_version_id'],
                    'requested_by' => $request->user()->id,
                    'request_type' => 'final_pdf',
                    'status' => 'completed',
                ]);
                GeneratedArtifact::create([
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

    public function update(
        Request $request,
        int $paper,
        ExaminationService $examinations,
        PaperQuestionMetrics $metrics,
    ): RedirectResponse {
        $exam = $this->ownedPaper($request, $paper);
        $validated = $this->validatePaper($request);
        $this->validateReadableSelections($request, $validated);
        $hasQuestions = collect($validated['sections'])
            ->sum(fn (array $section): int => count($section['questions'])) > 0;
        if ($hasQuestions && (int) $validated['details']['courseId'] !== (int) $exam->course_id) {
            throw ValidationException::withMessages([
                'details.courseId' => 'The course cannot be changed after questions have been added.',
            ]);
        }

        DB::transaction(function () use ($request, $exam, $validated, $examinations, $metrics): void {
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
            $revisionData = [
                'duration_minutes' => $details['durationMinutes'],
                'paper_meta' => $this->paperMeta($details),
                'created_by' => $request->user()->id,
                'change_summary' => 'Lecturer updated paper details and structure',
            ];

            if ($exam->status !== 'draft') {
                $revision = $examinations->createRevision($exam, $revisionData);
                $exam->update(['status' => 'draft']);
            } else {
                $revision->update([
                    'duration_minutes' => $revisionData['duration_minutes'],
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

    private function validatePaper(Request $request): array
    {
        $validated = $request->validate([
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

    private function paperMeta(array $details): array
    {
        return [
            'exam_type' => $details['examType'],
            'semester_name' => $details['semesterName'] ?? null,
            'session' => $details['session'] ?? null,
            'answer_in_space' => (bool) $details['answerInSpace'],
            'template_definition_id' => (int) $details['templateDefinitionId'],
        ];
    }

    private function paperTitle(Course $course, string $examType): string
    {
        $column = Schema::hasColumn('courses', 'code') ? 'code' : 'course_code';

        return trim($course->getAttribute($column).' '.$examType);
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

    private function templates(): Collection
    {
        return TemplateDefinition::query()
            ->with('versions')
            ->orderBy('name')
            ->get()
            ->map(function (TemplateDefinition $template): array {
                $version = $template->versions->sortByDesc('version_number')->first();
                $settings = is_array($version?->layout_settings_json) ? $version->layout_settings_json : [];
                $settings = app(TemplateLayoutSettings::class)->normalize($settings);
                $pageSettings = $settings['page'];
                $questionSettings = $settings['questions'];

                return [
                    'id' => $template->id,
                    'name' => $template->name.($template->code === 'UUM-EXAM' ? ' (default)' : ''),
                    'isDefault' => $template->code === 'UUM-EXAM',
                    'answerSpacePerMark' => (float) ($pageSettings['answerSpacePerMark'] ?? $pageSettings['answer_space_per_mark'] ?? 2.5),
                    'minAnswerSpace' => (float) $questionSettings['minAnswerSpaceCm'],
                ];
            })
            ->sortBy(fn (array $template): string => ($template['isDefault'] ? '0' : '1').$template['name'])
            ->values();
    }

    private function pickerQuestions(Request $request, int $courseId): Collection
    {
        if ($courseId <= 0) {
            return collect();
        }

        return Question::query()
            ->readableBy($request->user())
            ->where('course_id', $courseId)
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
                'title' => 'Structured Questions',
                'instructions' => 'Answer ALL questions in the space provided.',
                'questions' => [],
            ]);
        }

        $date = $exam->getRawOriginal('examination_date');

        return [
            'details' => [
                'courseId' => (int) $exam->course_id,
                'examType' => (string) ($meta['exam_type'] ?? ''),
                'semesterName' => (string) ($meta['semester_name'] ?? ''),
                'session' => (string) ($meta['session'] ?? ''),
                'venue' => (string) ($exam->venue ?? ''),
                'date' => $date ? substr((string) $date, 0, 10) : '',
                'startTime' => $exam->examination_time ? substr((string) $exam->examination_time, 0, 5) : '',
                'durationMinutes' => (string) ($revision->duration_minutes ?? ''),
                'answerInSpace' => (bool) ($meta['answer_in_space'] ?? true),
                'templateDefinitionId' => (string) ($meta['template_definition_id'] ?? ''),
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
