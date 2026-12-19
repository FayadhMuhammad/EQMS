<?php

namespace App\Http\Controllers;

use App\Models\Clo;
use App\Models\Course;
use App\Models\Question;
use App\Models\QuestionType;
use App\Models\ReviewCase;
use App\Models\Topic;
use App\Models\User;
use App\Services\ModerationService;
use App\Services\QuestionService;
use App\Services\PaperQuestionMetrics;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class LecturerQuestionController extends Controller
{
    public function index(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();

        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'course_id' => ['nullable', 'integer', 'exists:courses,id'],
            'question_type_id' => ['nullable', 'integer', 'exists:question_types,id'],
            'difficulty' => ['nullable', 'string', Rule::in(['Easy', 'Medium', 'Hard'])],
            'topic_id' => ['nullable', 'integer', 'exists:topics,id'],
            'clo_id' => ['nullable', 'integer', 'exists:clos,id'],
        ]);
        [$courseCodeColumn, $courseTitleColumn] = $this->courseColumns();

        $accessibleQuestions = fn (): Builder => Question::query()->readableBy($user);
        $accessibleCourseIds = $accessibleQuestions()->select('course_id')->distinct();
        $courseOptions = Course::query()
            ->whereIn('id', $accessibleCourseIds)
            ->with([
                'topics' => fn ($query) => $query->orderBy('name'),
                'clos' => fn ($query) => $query->orderBy('code'),
            ])
            ->orderBy($courseCodeColumn)
            ->get(['id', $courseCodeColumn, $courseTitleColumn]);
        $topicOptions = $courseOptions->flatMap(fn (Course $course) => $course->topics->map(fn (Topic $topic) => [
            'id' => $topic->id,
            'name' => $topic->name,
            'courseId' => $course->id,
            'courseCode' => $course->{$courseCodeColumn},
        ]))->values();
        $cloOptions = $courseOptions->flatMap(fn (Course $course) => $course->clos->map(fn (Clo $clo) => [
            'id' => $clo->id,
            'code' => $clo->code,
            'courseId' => $course->id,
            'courseCode' => $course->{$courseCodeColumn},
        ]))->values();

        $questions = $accessibleQuestions()
            ->with([
                "course:id,{$courseCodeColumn},{$courseTitleColumn}",
                'author:id,name',
                'currentRevision:id,question_id,question_type_id,prompt_text,default_marks,difficulty_level,section,question_number',
                'currentRevision.questionType:id,name',
                'currentRevision.topics:id,name',
                'currentRevision.clos:id,code',
            ])
            ->when($filters['search'] ?? null, function (Builder $query, string $search) use ($courseCodeColumn, $courseTitleColumn): void {
                $query->where(function (Builder $query) use ($search, $courseCodeColumn, $courseTitleColumn): void {
                    $query->whereHas('currentRevision', fn (Builder $revision) => $revision->where('prompt_text', 'like', "%{$search}%"))
                        ->orWhereHas('course', fn (Builder $course) => $course
                            ->where($courseCodeColumn, 'like', "%{$search}%")
                            ->orWhere($courseTitleColumn, 'like', "%{$search}%"))
                        ->orWhereHas('author', fn (Builder $author) => $author->where('name', 'like', "%{$search}%"));
                });
            })
            ->when($filters['course_id'] ?? null, fn (Builder $query, int $courseId) => $query->where('course_id', $courseId))
            ->when($filters['question_type_id'] ?? null, fn (Builder $query, int $typeId) => $query->whereHas('currentRevision', fn (Builder $revision) => $revision->where('question_type_id', $typeId)))
            ->when($filters['difficulty'] ?? null, fn (Builder $query, string $difficulty) => $query->whereHas('currentRevision', fn (Builder $revision) => $revision->where('difficulty_level', $difficulty)))
            ->when($filters['topic_id'] ?? null, fn (Builder $query, int $topicId) => $query->whereHas('currentRevision.topics', fn (Builder $topics) => $topics->where('topics.id', $topicId)))
            ->when($filters['clo_id'] ?? null, fn (Builder $query, int $cloId) => $query->whereHas('currentRevision.clos', fn (Builder $clos) => $clos->where('clos.id', $cloId)))
            ->latest('updated_at')
            ->paginate(10)
            ->withQueryString();
        $pageQuestionIds = $questions->getCollection()->pluck('id');
        $paperCounts = DB::table('question_selections as selections')
            ->join('question_revisions as revisions', 'revisions.id', '=', 'selections.question_revision_id')
            ->join('examination_sections as sections', 'sections.id', '=', 'selections.examination_section_id')
            ->join('examination_revisions as examination_revisions', 'examination_revisions.id', '=', 'sections.examination_revision_id')
            ->whereIn('revisions.question_id', $pageQuestionIds)
            ->select('revisions.question_id')
            ->selectRaw('COUNT(DISTINCT examination_revisions.examination_id) as paper_count')
            ->groupBy('revisions.question_id')
            ->pluck('paper_count', 'question_id');
        $latestFeedback = DB::table('review_cases as cases')
            ->join('question_revisions as revisions', 'revisions.id', '=', 'cases.target_question_revision_id')
            ->join('review_decisions as decisions', 'decisions.review_case_id', '=', 'cases.id')
            ->where('cases.case_type', 'question_revision')
            ->where('decisions.is_private_note', false)
            ->whereIn('revisions.question_id', $pageQuestionIds)
            ->orderByDesc('decisions.created_at')
            ->orderByDesc('decisions.id')
            ->get([
                'revisions.question_id',
                'decisions.decision',
                'decisions.feedback_comments',
            ])
            ->unique('question_id')
            ->keyBy('question_id');
        $questions->through(function (Question $question) use ($user, $courseCodeColumn, $courseTitleColumn, $paperCounts, $latestFeedback): array {
            $isOwner = $question->author_id === $user->id;
            $paperCount = (int) ($paperCounts[$question->id] ?? 0);
            $feedback = $isOwner ? $latestFeedback->get($question->id) : null;

            return [
                'id' => $question->id,
                'status' => $question->status,
                'updatedAt' => $question->updated_at?->toISOString(),
                'prompt' => $question->currentRevision?->prompt_text,
                'marks' => $question->currentRevision?->default_marks,
                'difficulty' => $question->currentRevision?->difficulty_level,
                'questionType' => $question->currentRevision?->questionType?->name,
                'questionNumber' => $question->currentRevision?->question_number,
                'topic' => $question->currentRevision?->topics->pluck('name')->implode(', '),
                'clo' => $question->currentRevision?->clos->pluck('code')->implode(', '),
                'owner' => $question->author?->name,
                'isOwner' => $isOwner,
                'paperCount' => $paperCount,
                'canEdit' => $isOwner && $question->status !== 'pending',
                'canDelete' => $isOwner && $question->status !== 'pending' && $paperCount === 0,
                'canSubmit' => $isOwner && in_array($question->status, ['draft', 'revision_requested', 'rejected'], true),
                'moderationFeedback' => $feedback ? [
                    'decision' => $feedback->decision,
                    'comments' => $feedback->feedback_comments,
                ] : null,
                'course' => $question->course ? [
                    'id' => $question->course->id,
                    'code' => $question->course->{$courseCodeColumn},
                    'title' => $question->course->{$courseTitleColumn},
                ] : null,
            ];
        });

        return Inertia::render('Lecturer/Questions/Index', [
            'statistics' => [
                'total' => $user->authoredQuestions()->where('status', '!=', 'deleted')->count(),
                'approved' => $user->authoredQuestions()->where('status', 'approved')->count(),
                'pending' => $user->authoredQuestions()->where('status', 'pending')->count(),
                'rejected' => $user->authoredQuestions()->where('status', 'rejected')->count(),
            ],
            'questions' => $questions,
            'filters' => [
                'search' => $filters['search'] ?? '',
                'course_id' => $filters['course_id'] ?? '',
                'question_type_id' => $filters['question_type_id'] ?? '',
                'difficulty' => $filters['difficulty'] ?? '',
                'topic_id' => $filters['topic_id'] ?? '',
                'clo_id' => $filters['clo_id'] ?? '',
            ],
            'courses' => $courseOptions->map(fn (Course $course) => [
                'id' => $course->id,
                'code' => $course->{$courseCodeColumn},
            ]),
            'questionTypes' => QuestionType::query()->orderBy('name')->get(['id', 'name']),
            'difficulties' => ['Easy', 'Medium', 'Hard'],
            'topics' => $topicOptions,
            'clos' => $cloOptions,
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('Lecturer/Questions/Create', $this->questionFormOptions());
    }

    public function show(Request $request, int $question): Response
    {
        $question = $this->accessibleQuestion($request->user(), $question);
        $isOwner = $question->author_id === $request->user()->id;
        $revision = $question->currentRevision;
        $optionsAvailable = Schema::hasTable('question_revision_options');
        [$courseCodeColumn, $courseTitleColumn] = $this->courseColumns();

        return Inertia::render('Lecturer/Questions/Show', [
            'question' => [
                'id' => $question->id,
                'status' => $question->status,
                'owner' => $question->author?->name,
                'isOwner' => $isOwner,
                'canEdit' => $isOwner,
                'course' => [
                    'code' => $question->course->{$courseCodeColumn},
                    'title' => $question->course->{$courseTitleColumn},
                ],
                'revision' => $revision ? [
                    'number' => $revision->revision_number,
                    'questionType' => $revision->questionType?->name,
                    'prompt' => $revision->prompt_text,
                    'suggestedAnswer' => $isOwner ? $revision->suggested_answer : null,
                    'markingScheme' => $isOwner ? $revision->marking_scheme : null,
                    'optionsAvailable' => $optionsAvailable,
                    'options' => $optionsAvailable ? $revision->options->map(fn ($option): array => [
                        'text' => $option->option_text,
                        'isCorrect' => $isOwner && $option->is_correct,
                    ])->all() : [],
                    'parts' => $revision->parts->map(fn ($part): array => [
                        'promptText' => $part->prompt_text,
                        'marks' => (float) $part->marks,
                        'suggestedAnswer' => $isOwner ? $part->suggested_answer : null,
                        'answerSpaceCm' => $part->answer_space_cm === null ? null : (float) $part->answer_space_cm,
                    ])->all(),
                    'marks' => $revision->default_marks,
                    'difficulty' => $revision->difficulty_level,
                    'section' => $revision->section,
                    'questionNumber' => $revision->question_number,
                    'topics' => $revision->topics->pluck('name')->all(),
                    'clos' => $revision->clos->map(fn (Clo $clo) => [
                        'code' => $clo->code,
                        'description' => $clo->description,
                    ])->all(),
                ] : null,
            ],
        ]);
    }

    public function edit(Request $request, int $question): Response
    {
        $question = $this->ownedQuestion($request->user(), $question);
        $revision = $question->currentRevision;

        return Inertia::render('Lecturer/Questions/Create', [
            ...$this->questionFormOptions(),
            'question' => [
                'id' => $question->id,
                'course_id' => $question->course_id,
                'question_type_id' => $revision?->question_type_id,
                'prompt_text' => $revision?->prompt_text ?? '',
                'suggested_answer' => $revision?->suggested_answer ?? '',
                'marking_scheme' => $revision?->marking_scheme ?? '',
                'default_marks' => $revision?->default_marks ?? '',
                'section' => $revision?->section ?? '',
                'question_number' => $revision?->question_number ?? '',
                'difficulty_level' => $revision?->difficulty_level ?? '',
                'topic_ids' => $revision?->topics->pluck('id')->all() ?? [],
                'clo_ids' => $revision?->clos->pluck('id')->all() ?? [],
                'parts' => $revision?->parts->map(fn ($part): array => [
                    'prompt_text' => $part->prompt_text,
                    'marks' => (string) $part->marks,
                    'suggested_answer' => $part->suggested_answer ?? '',
                    'answer_space_cm' => $part->answer_space_cm === null ? '' : (string) $part->answer_space_cm,
                ])->values()->all() ?? [],
                'status' => $question->status,
                'revision_number' => $revision?->revision_number ?? 0,
            ],
        ]);
    }

    public function store(Request $request, QuestionService $questionService): RedirectResponse
    {
        $validated = $this->validateQuestion($request);

        $questionService->createQuestion(
            questionData: [
                'course_id' => $validated['course_id'],
                'author_id' => $request->user()->id,
                'status' => 'draft',
            ],
            initialRevisionData: [
                'question_type_id' => $validated['question_type_id'] ?? null,
                'prompt_text' => $validated['prompt_text'],
                'suggested_answer' => $validated['suggested_answer'] ?? null,
                'marking_scheme' => $validated['marking_scheme'] ?? null,
                'default_marks' => $validated['default_marks'],
                'section' => $validated['section'] ?? null,
                'question_number' => $validated['question_number'] ?? null,
                'difficulty_level' => $validated['difficulty_level'] ?? null,
                'created_by' => $request->user()->id,
            ],
            cloIds: $validated['clo_ids'] ?? [],
            topicIds: $validated['topic_ids'] ?? [],
            parts: $validated['parts'] ?? [],
        );

        return redirect()->route('lecturer.questions.index')
            ->with('success', 'Question saved as a draft.');
    }

    public function update(Request $request, int $question, QuestionService $questionService): RedirectResponse
    {
        $question = $this->ownedQuestion($request->user(), $question);
        if ($question->status === 'pending') {
            abort(403, 'A question cannot be edited while it is under moderation.');
        }
        $validated = $this->validateQuestion($request);

        $questionService->createRevision(
            question: $question,
            revisionData: [
                'question_type_id' => $validated['question_type_id'] ?? null,
                'prompt_text' => $validated['prompt_text'],
                'suggested_answer' => $validated['suggested_answer'] ?? null,
                'marking_scheme' => $validated['marking_scheme'] ?? null,
                'default_marks' => $validated['default_marks'],
                'section' => $validated['section'] ?? null,
                'question_number' => $validated['question_number'] ?? null,
                'difficulty_level' => $validated['difficulty_level'] ?? null,
                'created_by' => $request->user()->id,
                'change_reason' => 'Lecturer edit',
            ],
            cloIds: $validated['clo_ids'] ?? [],
            topicIds: $validated['topic_ids'] ?? [],
            courseId: $validated['course_id'],
            parts: $validated['parts'] ?? [],
        );
        $question->update(['status' => 'draft']);

        return redirect()->route('lecturer.questions.show', $question->id)
            ->with('success', 'Question updated.');
    }

    public function submitForModeration(Request $request, int $question, ModerationService $moderation): RedirectResponse
    {
        DB::transaction(function () use ($request, $question, $moderation): void {
            $question = $request->user()->authoredQuestions()->lockForUpdate()->findOrFail($question);
            abort_unless(in_array($question->status, ['draft', 'revision_requested', 'rejected'], true), 422);

            $revision = $question->currentRevision;
            abort_unless($revision, 422, 'The question must have a saved revision before submission.');
            $moderation->submitQuestionForModeration($question, $revision, (int) $request->user()->id);
        });

        return redirect()->route('lecturer.questions.index')
            ->with('success', 'Question submitted to the moderator for review.');
    }

    public function destroy(Request $request, int $question): RedirectResponse
    {
        $result = DB::transaction(function () use ($request, $question): array {
            $question = $request->user()->authoredQuestions()->lockForUpdate()->findOrFail($question);
            abort_unless($question->status !== 'pending', 409, 'A question cannot be removed while it is under moderation.');
            if ($question->revisions()
                ->where(fn (Builder $revisions) => $revisions
                    ->whereHas('questionSelections')
                    ->orWhereHas('reviewCases'))
                ->exists()) {
                $question->update(['status' => 'deleted']);

                return ['archived' => true, 'questionId' => (int) $question->id];
            }

            $question->delete();

            return ['archived' => false, 'questionId' => (int) $question->id];
        });

        if (! $result['archived']) {
            Storage::disk('local')->deleteDirectory("question-images/{$result['questionId']}");
        }

        return redirect()->route('lecturer.questions.index')
            ->with(
                'success',
                $result['archived']
                    ? 'Question removed from the bank. Linked examination papers and review history are preserved.'
                    : 'Question deleted.',
            );
    }

    /**
     * @return array<string, mixed>
     */
    private function validateQuestion(Request $request): array
    {
        $validated = $request->validate([
            'course_id' => ['required', 'integer', 'exists:courses,id'],
            'question_type_id' => ['nullable', 'integer', 'exists:question_types,id'],
            'prompt_text' => ['required', 'string', 'max:50000'],
            'suggested_answer' => ['nullable', 'string', 'max:50000'],
            'marking_scheme' => ['nullable', 'string', 'max:50000'],
            'default_marks' => ['required', 'numeric', 'gt:0', 'max:999.99'],
            'section' => ['nullable', 'string', 'max:50'],
            'question_number' => ['nullable', 'string', 'max:50'],
            'difficulty_level' => ['nullable', 'string', Rule::in(['Easy', 'Medium', 'Hard'])],
            'parts' => ['sometimes', 'array', 'max:26'],
            'parts.*.prompt_text' => ['required', 'string', 'max:50000'],
            'parts.*.marks' => ['required', 'numeric', 'gt:0', 'max:999.99'],
            'parts.*.suggested_answer' => ['nullable', 'string', 'max:50000'],
            'parts.*.answer_space_cm' => ['nullable', 'numeric', 'min:0.1', 'max:100'],
            'topic_ids' => ['sometimes', 'array', 'max:1'],
            'topic_ids.*' => [
                'integer',
                Rule::exists(Topic::class, 'id')->where('course_id', $request->input('course_id')),
            ],
            'clo_ids' => ['sometimes', 'array', 'max:1'],
            'clo_ids.*' => [
                'integer',
                Rule::exists(Clo::class, 'id')->where('course_id', $request->input('course_id')),
            ],
        ]);

        $parts = $validated['parts'] ?? [];
        if ($parts !== []) {
            $totalMarks = PaperQuestionMetrics::marksFor(
                array_column($parts, 'marks'),
                (float) $validated['default_marks'],
            );
            if ($totalMarks > 999.99) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'parts' => 'The total marks for all parts cannot exceed 999.99.',
                ]);
            }
            $validated['default_marks'] = number_format($totalMarks, 2, '.', '');
        }

        return $validated;
    }

    private function accessibleQuestion(User $user, int $questionId): Question
    {
        [$courseCodeColumn, $courseTitleColumn] = $this->courseColumns();

        return Question::query()
            ->readableBy($user)
            ->with([
                "course:id,{$courseCodeColumn},{$courseTitleColumn}",
                'author:id,name',
                'currentRevision.topics:id,name',
                'currentRevision.clos:id,code,description',
                'currentRevision.questionType:id,name',
                'currentRevision.parts',
            ])
            ->findOrFail($questionId);
    }

    private function ownedQuestion(User $user, int $questionId): Question
    {
        [$courseCodeColumn, $courseTitleColumn] = $this->courseColumns();

        return $user->authoredQuestions()
            ->with([
                "course:id,{$courseCodeColumn},{$courseTitleColumn}",
                'currentRevision.topics:id,name',
                'currentRevision.clos:id,code,description',
                'currentRevision.questionType:id,name',
                'currentRevision.parts',
            ])
            ->findOrFail($questionId);
    }

    /**
     * @return array<string, mixed>
     */
   private function questionFormOptions(): array
   {
      [$courseCodeColumn, $courseTitleColumn] = $this->courseColumns();

       return [
           'courses' => Course::query()
               ->with([
                   'topics' => fn ($query) => $query->orderBy('sequence_order')->orderBy('name'),
                   'clos' => fn ($query) => $query->orderBy('code'),
               ])
               ->orderBy($courseCodeColumn)
               ->get(['id', $courseCodeColumn, $courseTitleColumn])
               ->map(fn (Course $course) => [
                   'id' => $course->id,
                   'code' => $course->{$courseCodeColumn},
                   'title' => $course->{$courseTitleColumn},
                    'topics' => $course->topics->map(fn ($topic) => [
                        'id' => $topic->id,
                        'name' => $topic->name,
                    ]),
                    'clos' => $course->clos->map(fn ($clo) => [
                        'id' => $clo->id,
                        'code' => $clo->code,
                    ]),
                ]),
            // Tambahkan baris ini agar questionTypes ikut terkirim ke frontend
            'questionTypes' => QuestionType::all(),
        ];
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function courseColumns(): array
    {
        $columns = Schema::getColumnListing('courses');

        return [
            in_array('code', $columns, true) ? 'code' : 'course_code',
            in_array('title', $columns, true) ? 'title' : 'course_name',
        ];
    }
}