<?php

namespace App\Http\Controllers;

use App\Models\Course;
use App\Models\Clo;
use App\Models\Department;
use App\Models\Examination;
use App\Models\ExaminationRevision;
use App\Models\ExaminationSection;
use App\Models\Question;
use App\Models\QuestionRevision;
use App\Models\QuestionType;
use App\Models\Topic;
use App\Services\ModerationService;
use App\Services\PaperHtmlSanitizer;
use App\Services\PaperQuestionMetrics;
use App\Services\QuestionService;
use DOMDocument;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class LecturerExaminationController extends Controller
{
    public function create(): Response
    {
        return Inertia::render('Lecturer/Examinations/Create', $this->questionBuilderOptions());
    }

    public function editQuestion(Request $request, int $question): Response
    {
        $question = Question::query()
            ->where('author_id', $request->user()->id)
            ->with(['currentRevision.options', 'currentRevision.topics', 'currentRevision.clos', 'currentRevision.parts'])
            ->findOrFail($question);
        $revision = $question->currentRevision;
        $types = $this->supportedQuestionTypes();
        $typeKey = collect($types)
            ->search(fn (QuestionType $type): bool => $type->id === $revision?->question_type_id);
        $options = $revision?->options ?? collect();

        return Inertia::render('Lecturer/Examinations/Create', [
            ...$this->questionBuilderOptions(),
            'question' => [
                'id' => $question->id,
                'course_id' => $question->course_id,
                'type' => $typeKey === false ? '' : $typeKey,
                'prompt_text' => $revision?->prompt_text ?? '',
                'suggested_answer' => $revision?->suggested_answer ?? '',
                'default_marks' => $revision?->default_marks ?? '',
                'difficulty_level' => $revision?->difficulty_level ?? '',
                'clo_id' => (string) ($revision?->clos->first()?->id ?? ''),
                'topic_id' => (string) ($revision?->topics->first()?->id ?? ''),
                'options' => $options->map(fn ($option): array => [
                    'text' => $option->option_text,
                    'is_correct' => $option->is_correct,
                ])->all(),
                'parts' => $revision?->parts->map(fn ($part): array => [
                    'text' => $part->prompt_text,
                    'marks' => (string) $part->marks,
                    'suggested_answer' => $part->suggested_answer ?? '',
                    'answer_space_cm' => $part->answer_space_cm === null ? '' : (string) $part->answer_space_cm,
                ])->all() ?? [],
            ],
        ]);
    }

    /**
     * @return array{departments: mixed, courses: mixed, questionTypes: mixed}
     */
    private function questionBuilderOptions(): array
    {
        $types = $this->supportedQuestionTypes();
        $courseColumns = Schema::getColumnListing('courses');
        $courseCodeColumn = in_array('code', $courseColumns, true) ? 'code' : 'course_code';
        $courseTitleColumn = in_array('title', $courseColumns, true) ? 'title' : 'course_name';

        return [
            'departments' => Department::query()
                ->orderBy('name')
                ->get(['id', 'code', 'name']),
            'courses' => Course::query()
                ->with([
                    'topics' => fn ($query) => $query->orderBy('sequence_order')->orderBy('name'),
                    'clos' => fn ($query) => $query->orderBy('code'),
                ])
                ->orderBy($courseCodeColumn)
                ->get(['id', 'department_id', $courseCodeColumn, $courseTitleColumn])
                ->map(fn (Course $course): array => [
                    'id' => $course->id,
                    'department_id' => $course->department_id,
                    'code' => $course->{$courseCodeColumn},
                    'title' => $course->{$courseTitleColumn},
                    'topics' => $course->topics->map(fn (Topic $topic): array => [
                        'id' => $topic->id,
                        'name' => $topic->name,
                    ]),
                    'clos' => $course->clos->map(fn (Clo $clo): array => [
                        'id' => $clo->id,
                        'code' => $clo->code,
                        'description' => $clo->description,
                    ]),
                ]),
            'questionTypes' => collect($types)->map(fn (QuestionType $type, string $key): array => [
                'key' => $key,
                'id' => $type->id,
                'name' => $key === 'multiple_choice' ? 'Multiple Choice' : 'Essay',
            ])->values(),
        ];
    }

    public function updateQuestionDraft(
        Request $request,
        int $question,
        QuestionService $questionService,
        PaperHtmlSanitizer $sanitizer,
        ModerationService $moderation,
    ): RedirectResponse {
        $question = Question::query()
            ->where('author_id', $request->user()->id)
            ->with('currentRevision')
            ->findOrFail($question);
        abort_if($question->status === 'pending', 403, 'A question cannot be edited while it is under moderation.');
        $types = $this->supportedQuestionTypes();
        $data = $request->all();
        $validator = validator($data, [
            'department_id' => ['required', 'string'],
            'course_id' => ['required', 'integer', 'exists:courses,id'],
            'questions' => ['required', 'array', 'size:1'],
            'questions.0.type' => ['required', 'string', Rule::in(array_keys($types))],
            'questions.0.prompt_text' => ['required', 'string', 'max:200000'],
            'questions.0.default_marks' => ['required', 'numeric', 'gt:0', 'max:999.99'],
            'questions.0.clo_id' => [
                'nullable',
                'integer',
                Rule::exists('clos', 'id')->where('course_id', $data['course_id'] ?? null),
            ],
            'questions.0.topic_id' => [
                'nullable',
                'integer',
                Rule::exists('topics', 'id')->where('course_id', $data['course_id'] ?? null),
            ],
            'questions.0.difficulty_level' => ['nullable', 'string', Rule::in(['Easy', 'Medium', 'Hard'])],
            'questions.0.options' => ['sometimes', 'array', 'max:10'],
            'questions.0.options.*' => ['nullable', 'string', 'max:1000'],
            'questions.0.correct_option' => ['nullable', 'integer', 'min:0'],
            'questions.0.suggested_answer' => ['nullable', 'string', 'max:50000'],
            'questions.0.parts' => ['sometimes', 'array', 'max:26'],
            'questions.0.parts.*.text' => ['required', 'string', 'max:50000'],
            'questions.0.parts.*.marks' => ['required', 'numeric', 'gt:0', 'max:999.99'],
            'questions.0.parts.*.suggested_answer' => ['nullable', 'string', 'max:50000'],
            'questions.0.parts.*.answer_space_cm' => ['nullable', 'numeric', 'min:0.1', 'max:100'],
            'questions.0.image_files' => ['sometimes', 'array'],
            'questions.0.image_files.*' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);
        $validator->after(function ($validator) use ($data, $types): void {
            $courseQuery = Course::query()->whereKey($data['course_id'] ?? null);
            if (($data['department_id'] ?? null) === 'unassigned') {
                $courseQuery->whereNull('department_id');
            } elseif (filter_var($data['department_id'] ?? null, FILTER_VALIDATE_INT)) {
                $courseQuery->where('department_id', (int) $data['department_id']);
            } else {
                $validator->errors()->add('department_id', 'Select a valid department.');
            }
            if (! $courseQuery->exists()) {
                $validator->errors()->add('course_id', 'Select a course in the chosen department.');
            }

            $questionData = $data['questions'][0] ?? [];
            if (($questionData['type'] ?? null) === 'multiple_choice') {
                $options = is_array($questionData['options'] ?? null) ? $questionData['options'] : [];
                $filledOptions = array_filter($options, fn ($option): bool => is_string($option) && trim($option) !== '');
                if (count($options) < 2 || count($options) > 10 || count($filledOptions) !== count($options)) {
                    $validator->errors()->add('questions.0.options', 'Provide between 2 and 10 non-empty answer options.');
                }
                if (! isset($questionData['correct_option']) || ! array_key_exists((int) $questionData['correct_option'], $options)) {
                    $validator->errors()->add('questions.0.correct_option', 'Select the correct answer option.');
                }
                if (! isset($types['multiple_choice'])) {
                    $validator->errors()->add('questions.0.type', 'The Multiple Choice question type is not configured.');
                }
            } elseif (($questionData['type'] ?? null) === 'essay' && ! isset($types['essay'])) {
                $validator->errors()->add('questions.0.type', 'The Essay question type is not configured.');
            }
        });
        $validated = $validator->validate();
        $validated['questions'] = $this->applyPartMarks($validated['questions']);
        $questionData = $validated['questions'][0];
        $storedImages = [];

        try {
            DB::transaction(function () use ($request, $question, $questionService, $sanitizer, $moderation, $validated, $questionData, $types, &$storedImages): void {
                $revision = $questionService->createRevision(
                    question: $question,
                    revisionData: [
                        'question_type_id' => $types[$questionData['type']]->id,
                        'prompt_text' => '<p>Question prompt</p>',
                        'suggested_answer' => $questionData['type'] === 'essay' && filled($questionData['suggested_answer'] ?? null)
                            ? $sanitizer->sanitize($questionData['suggested_answer'])
                            : null,
                        'default_marks' => $questionData['default_marks'],
                        'difficulty_level' => $questionData['difficulty_level'] ?? null,
                        'created_by' => $request->user()->id,
                        'change_reason' => 'Lecturer edit',
                    ],
                    cloIds: filled($questionData['clo_id'] ?? null) ? [(int) $questionData['clo_id']] : [],
                    topicIds: filled($questionData['topic_id'] ?? null) ? [(int) $questionData['topic_id']] : [],
                    courseId: (int) $validated['course_id'],
                    parts: $this->normalizeParts($questionData['parts'] ?? []),
                );
                $prompt = $this->storeQuestionImages(
                    $questionData['prompt_text'],
                    $questionData['image_files'] ?? [],
                    $question->id,
                    $sanitizer,
                    $storedImages,
                    'questions.0.prompt_text',
                );
                $revision->update(['prompt_text' => $prompt]);
                DB::table('question_revision_options')->where('question_revision_id', $revision->id)->delete();

                if ($questionData['type'] === 'multiple_choice') {
                    foreach ($questionData['options'] as $index => $option) {
                        DB::table('question_revision_options')->insert([
                            'question_revision_id' => $revision->id,
                            'sequence_order' => $index + 1,
                            'option_text' => trim($option),
                            'is_correct' => $index === (int) $questionData['correct_option'],
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                    }
                }
                $moderation->submitQuestionForModeration($question, $revision, (int) $request->user()->id);
            });
        } catch (\Throwable $exception) {
            Storage::disk('local')->delete($storedImages);
            throw $exception;
        }

        return redirect()->route('lecturer.questions.show', $question->id)
            ->with('success', 'Question submitted to the moderator for review.');
    }

    public function storeQuestionDrafts(
        Request $request,
        QuestionService $questionService,
        PaperHtmlSanitizer $sanitizer,
        ModerationService $moderation,
    ): RedirectResponse {
        $types = $this->supportedQuestionTypes();
        $data = $request->all();
        $validator = validator($data, [
            'department_id' => ['required', 'string'],
            'course_id' => ['required', 'integer', 'exists:courses,id'],
            'questions' => ['required', 'array', 'min:1', 'max:100'],
            'questions.*.type' => ['required', 'string', Rule::in(array_keys($types))],
            'questions.*.prompt_text' => ['required', 'string', 'max:200000'],
            'questions.*.default_marks' => ['required', 'numeric', 'gt:0', 'max:999.99'],
            'questions.*.clo_id' => [
                'nullable',
                'integer',
                Rule::exists('clos', 'id')->where('course_id', $data['course_id'] ?? null),
            ],
            'questions.*.topic_id' => [
                'nullable',
                'integer',
                Rule::exists('topics', 'id')->where('course_id', $data['course_id'] ?? null),
            ],
            'questions.*.difficulty_level' => ['nullable', 'string', Rule::in(['Easy', 'Medium', 'Hard'])],
            'questions.*.options' => ['sometimes', 'array', 'max:10'],
            'questions.*.options.*' => ['nullable', 'string', 'max:1000'],
            'questions.*.correct_option' => ['nullable', 'integer', 'min:0'],
            'questions.*.suggested_answer' => ['nullable', 'string', 'max:50000'],
            'questions.*.parts' => ['sometimes', 'array', 'max:26'],
            'questions.*.parts.*.text' => ['required', 'string', 'max:50000'],
            'questions.*.parts.*.marks' => ['required', 'numeric', 'gt:0', 'max:999.99'],
            'questions.*.parts.*.suggested_answer' => ['nullable', 'string', 'max:50000'],
            'questions.*.parts.*.answer_space_cm' => ['nullable', 'numeric', 'min:0.1', 'max:100'],
            'questions.*.image_files' => ['sometimes', 'array'],
            'questions.*.image_files.*' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);
        $validator->after(function ($validator) use ($data, $types): void {
            $courseQuery = Course::query()->whereKey($data['course_id'] ?? null);
            if (($data['department_id'] ?? null) === 'unassigned') {
                $courseQuery->whereNull('department_id');
            } elseif (filter_var($data['department_id'] ?? null, FILTER_VALIDATE_INT)) {
                $courseQuery->where('department_id', (int) $data['department_id']);
            } else {
                $validator->errors()->add('department_id', 'Select a valid department.');
            }
            if (! $courseQuery->exists()) {
                $validator->errors()->add('course_id', 'Select a course in the chosen department.');
            }

            foreach (is_array($data['questions'] ?? null) ? $data['questions'] : [] as $index => $question) {
                if (! is_array($question)) {
                    continue;
                }

                if (($question['type'] ?? null) === 'multiple_choice') {
                    $options = is_array($question['options'] ?? null) ? $question['options'] : [];
                    $filledOptions = array_filter($options, fn ($option): bool => is_string($option) && trim($option) !== '');
                    if (count($options) < 2 || count($options) > 10 || count($filledOptions) !== count($options)) {
                        $validator->errors()->add("questions.{$index}.options", 'Provide between 2 and 10 non-empty answer options.');
                    }
                    if (! isset($question['correct_option']) || ! array_key_exists((int) $question['correct_option'], $options)) {
                        $validator->errors()->add("questions.{$index}.correct_option", 'Select the correct answer option.');
                    }
                    if (! isset($types['multiple_choice'])) {
                        $validator->errors()->add("questions.{$index}.type", 'The Multiple Choice question type is not configured.');
                    }
                } elseif (($question['type'] ?? null) === 'essay' && ! isset($types['essay'])) {
                    $validator->errors()->add("questions.{$index}.type", 'The Essay question type is not configured.');
                }
            }
        });
        $validated = $validator->validate();
        $validated['questions'] = $this->applyPartMarks($validated['questions']);
        $storedImages = [];

        try {
            DB::transaction(function () use ($request, $validated, $types, $questionService, $sanitizer, $moderation, &$storedImages): void {
                foreach ($validated['questions'] as $index => $questionData) {
                    $question = $questionService->createQuestion(
                        questionData: [
                            'course_id' => $validated['course_id'],
                            'author_id' => $request->user()->id,
                            'status' => 'draft',
                        ],
                        initialRevisionData: [
                            'question_type_id' => $types[$questionData['type']]->id,
                            'prompt_text' => '<p>Question prompt</p>',
                            'suggested_answer' => $questionData['type'] === 'essay' && filled($questionData['suggested_answer'] ?? null)
                                ? $sanitizer->sanitize($questionData['suggested_answer'])
                                : null,
                            'default_marks' => $questionData['default_marks'],
                            'difficulty_level' => $questionData['difficulty_level'] ?? null,
                            'question_number' => (string) ($index + 1),
                            'created_by' => $request->user()->id,
                            'change_reason' => 'Created as a question draft',
                        ],
                        cloIds: filled($questionData['clo_id'] ?? null) ? [(int) $questionData['clo_id']] : [],
                        topicIds: filled($questionData['topic_id'] ?? null) ? [(int) $questionData['topic_id']] : [],
                        parts: $this->normalizeParts($questionData['parts'] ?? []),
                    );

                    $revision = $question->currentRevision;
                    $prompt = $this->storeQuestionImages(
                        $questionData['prompt_text'],
                        $questionData['image_files'] ?? [],
                        $question->id,
                        $sanitizer,
                        $storedImages,
                        "questions.{$index}.prompt_text",
                    );
                    $revision->update(['prompt_text' => $prompt]);

                    if ($questionData['type'] === 'multiple_choice') {
                        foreach ($questionData['options'] as $optionIndex => $optionText) {
                            DB::table('question_revision_options')->insert([
                                'question_revision_id' => $revision->id,
                                'sequence_order' => $optionIndex + 1,
                                'option_text' => trim($optionText),
                                'is_correct' => $optionIndex === (int) $questionData['correct_option'],
                                'created_at' => now(),
                                'updated_at' => now(),
                            ]);
                        }
                    }
                    $moderation->submitQuestionForModeration($question, $revision, (int) $request->user()->id);
                }
            });
        } catch (\Throwable $exception) {
            Storage::disk('local')->delete($storedImages);
            throw $exception;
        }

        return redirect()->route('lecturer.questions.index')
            ->with('success', count($validated['questions']).' question(s) submitted to the moderator for review.');
    }

    public function store(
        Request $request,
        QuestionService $questionService,
        PaperHtmlSanitizer $sanitizer,
    ): RedirectResponse {
        $types = $this->supportedQuestionTypes();
        $data = $request->all();
        $validator = validator($data, [
            'title' => ['required', 'string', 'max:255'],
            'course_id' => ['required', 'integer', 'exists:courses,id'],
            'examination_date' => ['required', 'date'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i', 'after:start_time'],
            'venue' => ['required', 'string', 'max:255'],
            'instructions_text' => ['nullable', 'string', 'max:10000'],
            'questions' => ['required', 'array', 'min:1', 'max:100'],
            'questions.*.type' => ['required', 'string', Rule::in(array_keys($types))],
            'questions.*.prompt_text' => ['required', 'string', 'max:200000'],
            'questions.*.default_marks' => ['required', 'numeric', 'gt:0', 'max:999.99'],
            'questions.*.clo_id' => [
                'nullable',
                'integer',
                Rule::exists('clos', 'id')->where('course_id', $data['course_id'] ?? null),
            ],
            'questions.*.topic_id' => [
                'nullable',
                'integer',
                Rule::exists('topics', 'id')->where('course_id', $data['course_id'] ?? null),
            ],
            'questions.*.difficulty_level' => ['nullable', 'string', Rule::in(['Easy', 'Medium', 'Hard'])],
            'questions.*.options' => ['sometimes', 'array', 'max:10'],
            'questions.*.options.*' => ['nullable', 'string', 'max:1000'],
            'questions.*.correct_option' => ['nullable', 'integer', 'min:0'],
            'questions.*.suggested_answer' => ['nullable', 'string', 'max:50000'],
            'questions.*.parts' => ['sometimes', 'array', 'max:26'],
            'questions.*.parts.*.text' => ['required', 'string', 'max:50000'],
            'questions.*.parts.*.marks' => ['required', 'numeric', 'gt:0', 'max:999.99'],
            'questions.*.parts.*.suggested_answer' => ['nullable', 'string', 'max:50000'],
            'questions.*.parts.*.answer_space_cm' => ['nullable', 'numeric', 'min:0.1', 'max:100'],
            'questions.*.image_files' => ['sometimes', 'array'],
            'questions.*.image_files.*' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'content_blocks' => ['sometimes', 'array', 'min:1', 'max:200'],
            'content_blocks.*.id' => ['required_with:content_blocks', 'string', 'max:100'],
            'content_blocks.*.type' => ['required_with:content_blocks', 'string', Rule::in(['title', 'instruction', 'question'])],
            'content_blocks.*.text' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'content_blocks.*.description' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'content_blocks.*.question_index' => ['sometimes', 'integer', 'min:0'],
        ]);

        $validator->after(function ($validator) use ($data, $types): void {
            $questions = is_array($data['questions'] ?? null) ? $data['questions'] : [];
            $marksInCents = 0;
            foreach ($questions as $index => $question) {
                if (! is_array($question)) {
                    continue;
                }
                if (is_numeric($question['default_marks'] ?? null)) {
                    $marksInCents += (int) round((float) $question['default_marks'] * 100);
                }
                if (($question['type'] ?? null) === 'multiple_choice') {
                    $options = is_array($question['options'] ?? null) ? $question['options'] : [];
                    $filledOptions = array_values(array_filter(
                        $options,
                        fn ($option): bool => is_string($option) && trim($option) !== '',
                    ));
                    if (count($options) < 2 || count($options) > 10 || count($filledOptions) !== count($options)) {
                        $validator->errors()->add("questions.{$index}.options", 'Provide between 2 and 10 non-empty answer options.');
                    }
                    if (! isset($question['correct_option']) || ! array_key_exists((int) $question['correct_option'], $options)) {
                        $validator->errors()->add("questions.{$index}.correct_option", 'Select the correct answer option.');
                    }
                    if (! isset($types['multiple_choice'])) {
                        $validator->errors()->add("questions.{$index}.type", 'The Multiple Choice question type is not configured.');
                    }
                } elseif (($question['type'] ?? null) === 'essay' && ! isset($types['essay'])) {
                    $validator->errors()->add("questions.{$index}.type", 'The Essay question type is not configured.');
                }
            }
            $blocks = $data['content_blocks'] ?? null;
            if (is_array($blocks)) {
                $questionIndexes = [];
                foreach ($blocks as $index => $block) {
                    if (!is_array($block)) {
                        continue;
                    }
                    $type = $block['type'] ?? null;
                    if (in_array($type, ['title', 'instruction'], true)) {
                        $text = is_string($block['text'] ?? null) ? trim(strip_tags($block['text'])) : '';
                        if ($type === 'instruction' && $text === '') {
                            $validator->errors()->add("content_blocks.{$index}.text", 'Enter text for this paper block.');
                        }
                    }
                    if ($type === 'title') {
                        $titleText = is_string($block['text'] ?? null) ? trim(strip_tags($block['text'])) : '';
                        if ($titleText === '') {
                            $validator->errors()->add("content_blocks.{$index}.text", 'Enter text for this paper block.');
                        } elseif (mb_strlen($titleText) > 255) {
                            $validator->errors()->add("content_blocks.{$index}.text", 'The section title may not be greater than 255 characters.');
                        }
                    }
                    if ($type === 'question') {
                        $questionIndex = filter_var($block['question_index'] ?? null, FILTER_VALIDATE_INT);
                        if ($questionIndex === false || !array_key_exists($questionIndex, $questions)) {
                            $validator->errors()->add("content_blocks.{$index}.question_index", 'This block must refer to a question.');
                        } else {
                            $questionIndexes[] = $questionIndex;
                        }
                    }
                }
                if (count($questionIndexes) !== count($questions)
                    || count(array_unique($questionIndexes)) !== count($questions)) {
                    $validator->errors()->add('content_blocks', 'Include each question exactly once in the paper.');
                }
            }
            if ($marksInCents > 999999) {
                $validator->errors()->add('questions', 'The total marks cannot exceed 9999.99.');
            }
        });

        $validated = $validator->validate();
        $validated['questions'] = $this->applyPartMarks($validated['questions']);
        $duration = $this->durationMinutes($validated['start_time'], $validated['end_time']);
        $storedImages = [];
        $renderedQuestions = [];
        $contentBlocks = $validated['content_blocks'] ?? array_map(
            fn (int $index): array => ['type' => 'question', 'question_index' => $index],
            array_keys($validated['questions']),
        );
        $questionNumbers = [];
        $sectionQuestionNumber = 0;
        foreach ($contentBlocks as $block) {
            if ($block['type'] === 'title') {
                $sectionQuestionNumber = 0;
            } elseif ($block['type'] === 'question') {
                $questionIndex = (int) $block['question_index'];
                $questionNumbers[$questionIndex] = ++$sectionQuestionNumber;
            }
        }

        try {
            $examination = DB::transaction(function () use (
                $request,
                $validated,
                $types,
                $questionService,
                $sanitizer,
                $duration,
                $contentBlocks,
                $questionNumbers,
                &$storedImages,
                &$renderedQuestions,
            ): Examination {
                $examination = Examination::create([
                    'course_id' => $validated['course_id'],
                    'title' => $validated['title'],
                    'examination_date' => $validated['examination_date'],
                    'examination_time' => $validated['start_time'],
                    'venue' => $validated['venue'],
                    'creator_id' => $request->user()->id,
                    'status' => 'draft',
                    'confidentiality_classification' => 'confidential',
                ]);

                $revision = ExaminationRevision::create([
                    'examination_id' => $examination->id,
                    'revision_number' => 1,
                    'instructions_text' => filled($validated['instructions_text'] ?? null)
                        ? trim(strip_tags($validated['instructions_text']))
                        : null,
                    'duration_minutes' => $duration,
                    'total_marks' => collect($validated['questions'])->sum(
                        fn (array $question): float => (float) $question['default_marks'],
                    ),
                    'created_by' => $request->user()->id,
                    'change_summary' => 'Initial examination paper draft',
                    'created_at' => now(),
                ]);
                $examination->update(['current_revision_id' => $revision->id]);

                $section = ExaminationSection::create([
                    'examination_revision_id' => $revision->id,
                    'section_code' => 'A',
                    'title' => 'Section A',
                    'instructions' => null,
                    'sequence_order' => 1,
                    'section_marks' => (float) $revision->total_marks,
                ]);

                foreach ($validated['questions'] as $index => $questionData) {
                    $question = $questionService->createQuestion(
                        questionData: [
                            'course_id' => $validated['course_id'],
                            'author_id' => $request->user()->id,
                            'status' => 'draft',
                        ],
                        initialRevisionData: [
                            'question_type_id' => $types[$questionData['type']]->id,
                            'prompt_text' => '<p>Question prompt</p>',
                            'suggested_answer' => $questionData['type'] === 'essay' && filled($questionData['suggested_answer'] ?? null)
                                ? $sanitizer->sanitize($questionData['suggested_answer'])
                                : null,
                            'default_marks' => $questionData['default_marks'],
                            'difficulty_level' => $questionData['difficulty_level'] ?? null,
                            'section' => 'A',
                            'question_number' => (string) ($questionNumbers[$index] ?? ($index + 1)),
                            'created_by' => $request->user()->id,
                            'change_reason' => 'Created with examination paper',
                        ],
                        cloIds: filled($questionData['clo_id'] ?? null) ? [(int) $questionData['clo_id']] : [],
                        topicIds: filled($questionData['topic_id'] ?? null) ? [(int) $questionData['topic_id']] : [],
                        parts: $this->normalizeParts($questionData['parts'] ?? []),
                    );

                    /** @var QuestionRevision $questionRevision */
                    $questionRevision = $question->currentRevision;
                    $prompt = $this->storeQuestionImages(
                        $questionData['prompt_text'],
                        $questionData['image_files'] ?? [],
                        $question->id,
                        $sanitizer,
                        $storedImages,
                        "questions.{$index}.prompt_text",
                    );
                    $questionRevision->update(['prompt_text' => $prompt]);

                    $questionHtml = '<h2>Question '.($questionNumbers[$index] ?? ($index + 1)).'</h2>'.$prompt;
                    if ($questionData['type'] === 'multiple_choice') {
                        $questionHtml .= '<ol>';
                        foreach ($questionData['options'] as $optionIndex => $optionText) {
                            DB::table('question_revision_options')->insert([
                                'question_revision_id' => $questionRevision->id,
                                'sequence_order' => $optionIndex + 1,
                                'option_text' => trim($optionText),
                                'is_correct' => $optionIndex === (int) $questionData['correct_option'],
                                'created_at' => now(),
                                'updated_at' => now(),
                            ]);
                            $questionHtml .= '<li>'.e(trim($optionText)).'</li>';
                        }
                        $questionHtml .= '</ol>';
                    }
                    $renderedQuestions[$index] = $questionHtml;

                    $section->questionSelections()->create([
                        'question_revision_id' => $questionRevision->id,
                        'sequence_order' => $index + 1,
                        'allocated_marks_override' => null,
                    ]);
                }

                $paperHtml = '';
                foreach ($contentBlocks as $block) {
                    if ($block['type'] === 'title') {
                        $titleHtml = trim($block['text']);
                        $titleHtml = preg_replace('#</?(?:p|div)(?:\s[^>]*)?>#i', '<br>', $titleHtml) ?? $titleHtml;
                        $titleHtml = preg_replace('#\A(?:<br>\s*)+|(?:<br>\s*)+\z#i', '', $titleHtml) ?? $titleHtml;
                        $titleContent = preg_replace('#\A<p>(.*)</p>\z#s', '$1', $titleHtml) ?? $titleHtml;
                        $paperHtml .= '<h2>'.$titleContent.'</h2>';
                        if (filled(strip_tags($block['description'] ?? ''))) {
                            $paperHtml .= $block['description'];
                        }
                    } elseif ($block['type'] === 'instruction') {
                        $paperHtml .= $block['text'];
                    } else {
                        $paperHtml .= $renderedQuestions[$block['question_index']];
                    }
                }
                DB::table('examination_revisions')
                    ->where('id', $revision->id)
                    ->update(['paper_html' => $sanitizer->sanitize($paperHtml)]);

                return $examination;
            });
        } catch (\Throwable $exception) {
            Storage::disk('local')->delete($storedImages);
            throw $exception;
        }

        return redirect()->route('lecturer.questions.index')
            ->with('success', "Examination paper \"{$examination->title}\" saved with ".count($validated['questions']).' questions.');
    }

    /**
     * @return array<string, QuestionType>
     */
    private function supportedQuestionTypes(): array
    {
        $types = [];

        foreach (QuestionType::query()->get() as $type) {
            $code = strtolower(str_replace(['-', ' '], '_', $type->code));
            $name = strtolower($type->name);
            if (in_array($code, ['mcq', 'multiple_choice', 'multiple_choice_question'], true)
                || str_contains($name, 'multiple choice')) {
                $types['multiple_choice'] ??= $type;
            } elseif ($code === 'essay' || str_contains($name, 'essay')) {
                $types['essay'] ??= $type;
            }
        }

        return $types;
    }

    private function durationMinutes(string $start, string $end): int
    {
        [$startHour, $startMinute] = array_map('intval', explode(':', $start));
        [$endHour, $endMinute] = array_map('intval', explode(':', $end));

        return ($endHour * 60 + $endMinute) - ($startHour * 60 + $startMinute);
    }

    /**
     * @param  array<string, UploadedFile>  $imageFiles
     * @param  list<string>  $storedImages
     */
    private function storeQuestionImages(
        string $html,
        array $imageFiles,
        int $questionId,
        PaperHtmlSanitizer $sanitizer,
        array &$storedImages,
        string $errorKey,
    ): string {
        $document = new DOMDocument('1.0', 'UTF-8');
        $previousErrorMode = libxml_use_internal_errors(true);

        try {
            $document->loadHTML(
                '<?xml encoding="UTF-8"><div id="question-root">'.$html.'</div>',
                LIBXML_HTML_NODEFDTD | LIBXML_NONET,
            );
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previousErrorMode);
        }

        $root = $document->getElementById('question-root');
        if (! $root) {
            throw ValidationException::withMessages([$errorKey => 'The question content could not be parsed.']);
        }

        foreach ($root->getElementsByTagName('img') as $image) {
            $src = $image->getAttribute('src');
            if (preg_match(
                '/\A\/lecturer\/question-images\/'.preg_quote((string) $questionId, '/').'\/[a-f0-9]{32}\.(?:jpe?g|png|webp)\z/',
                $src,
            )) {
                continue;
            }
            if (! preg_match('/\Aeqms-image:([a-f0-9]{32})\z/', $src, $matches)) {
                throw ValidationException::withMessages([$errorKey => 'Insert images using the image control provided.']);
            }

            $token = $matches[1];
            $file = $imageFiles[$token] ?? null;
            if (! $file instanceof UploadedFile) {
                throw ValidationException::withMessages([$errorKey => 'A selected image is missing. Please insert it again.']);
            }

            $extension = strtolower((string) $file->guessExtension());
            if (! in_array($extension, ['jpg', 'jpeg', 'png', 'webp'], true)) {
                throw ValidationException::withMessages([$errorKey => 'Images must be JPG, PNG, or WebP files.']);
            }

            $filename = bin2hex(random_bytes(16)).'.'.$extension;
            $path = "question-images/{$questionId}/{$filename}";
            $storedImages[] = $path;
            if (! Storage::disk('local')->put($path, $file->getContent())) {
                throw new \RuntimeException('Unable to save an uploaded question image.');
            }

            $image->setAttribute('src', "/lecturer/question-images/{$questionId}/{$filename}");
            $image->removeAttribute('data-eqms-token');
            $image->removeAttribute('onerror');
        }

        foreach (array_keys($imageFiles) as $token) {
            if (! preg_match('/\A[a-f0-9]{32}\z/', (string) $token)) {
                throw ValidationException::withMessages([$errorKey => 'An image upload identifier is invalid.']);
            }
        }

        $content = '';
        foreach ($root->childNodes as $child) {
            $content .= $document->saveHTML($child);
        }

        return $sanitizer->sanitize($content);
    }

    /**
     * @param  array<int, array<string, mixed>>  $questions
     * @return array<int, array<string, mixed>>
     */
    private function applyPartMarks(array $questions): array
    {
        foreach ($questions as $index => &$question) {
            $parts = $question['parts'] ?? [];
            if ($parts === []) {
                continue;
            }

            $total = PaperQuestionMetrics::marksFor(
                array_column($parts, 'marks'),
                (float) $question['default_marks'],
            );
            if ($total > 999.99) {
                throw ValidationException::withMessages([
                    "questions.{$index}.parts" => 'The total marks for a question cannot exceed 999.99.',
                ]);
            }
            $question['default_marks'] = $total;
        }
        unset($question);

        return $questions;
    }

    /**
     * @param  array<int, array<string, mixed>>  $parts
     * @return array<int, array<string, mixed>>
     */
    private function normalizeParts(array $parts): array
    {
        return array_map(fn (array $part): array => [
            'prompt_text' => $part['text'],
            'marks' => $part['marks'],
            'suggested_answer' => $part['suggested_answer'] ?? null,
            'answer_space_cm' => $part['answer_space_cm'] ?? null,
        ], array_values($parts));
    }
}
