<?php

namespace Tests\Feature;

use App\Models\Clo;
use App\Models\Course;
use App\Models\Department;
use App\Models\Question;
use App\Models\QuestionType;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class LecturerQuestionBankTest extends TestCase
{
    use RefreshDatabase;

    private User $lecturer;
    private Course $course;
    private Topic $topic;
    private Clo $clo;

    protected function setUp(): void
    {
        parent::setUp();

        $role = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $this->lecturer = User::create([
            'name' => 'questionauthor',
            'email' => 'question.author@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $this->lecturer->id, 'role_id' => $role->id]);

        $this->course = Course::create([
            'code' => 'EQMS101',
            'title' => 'Assessment Design',
        ]);
        $this->topic = Topic::create([
            'course_id' => $this->course->id,
            'code' => 'TOPIC1',
            'name' => 'Assessment foundations',
        ]);
        $this->clo = Clo::create([
            'course_id' => $this->course->id,
            'code' => 'CLO1',
            'description' => 'Explain assessment principles.',
        ]);
    }

    public function test_question_bank_lists_only_the_authenticated_lecturers_questions(): void
    {
        $this->actingAs($this->lecturer);
        $ownedQuestion = $this->createQuestion('Explain formative assessment.');

        $otherLecturer = User::create([
            'name' => 'anotherlecturer',
            'email' => 'another.lecturer@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        $otherQuestion = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $otherLecturer->id],
            ['prompt_text' => 'Question belonging to another lecturer.', 'default_marks' => 2]
        );

        $this->get('/lecturer/questions')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Questions/Index')
                ->where('statistics', [
                    'total' => 1,
                    'approved' => 0,
                    'pending' => 0,
                    'rejected' => 0,
                ])
                ->has('questions.data', 1)
                ->where('questions.data.0.id', $ownedQuestion->id)
                ->where('questions.data.0.prompt', 'Explain formative assessment.')
                ->where('questions.data.0.course.title', 'Assessment Design')
                ->missing('questions.data.1'));

        $this->assertNotSame($ownedQuestion->id, $otherQuestion->id);
    }

    public function test_lecturer_can_submit_question_and_moderator_can_decide_with_feedback(): void
    {
        $this->actingAs($this->lecturer);
        $question = $this->createQuestion('Explain formative assessment.');

        $this->get('/lecturer/questions')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('questions.data.0.canSubmit', true)
                ->where('questions.data.0.canEdit', true));
        $this->post("/lecturer/questions/{$question->id}/submit")
            ->assertRedirect('/lecturer/questions')
            ->assertSessionHas('success', 'Question submitted to the moderator for review.');

        $question->refresh();
        $this->assertSame('pending', $question->status);
        $this->get('/lecturer/questions')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('questions.data.0.canSubmit', false)
                ->where('questions.data.0.canEdit', false)
                ->where('questions.data.0.canDelete', false));
        $this->assertDatabaseHas('review_cases', [
            'case_type' => 'question_revision',
            'target_question_revision_id' => $question->current_revision_id,
            'status' => 'pending',
        ]);
        $this->post("/lecturer/questions/{$question->id}/submit")->assertStatus(422);
        $this->delete("/lecturer/questions/{$question->id}")->assertStatus(409);
        $this->put("/lecturer/questions/{$question->id}", [
            'course_id' => $this->course->id,
            'prompt_text' => 'Edited while being moderated.',
            'default_marks' => 5,
        ])->assertForbidden();

        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);
        $moderator = User::create([
            'name' => 'questionmoderator',
            'email' => 'question.moderator@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $moderator->id, 'role_id' => $moderatorRole->id]);

        $this->actingAs($moderator)
            ->get('/moderator/dashboard')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Moderator/ReviewQueue')
                ->has('reviewCases', 1)
                ->where('reviewCases.0.question.prompt', 'Explain formative assessment.')
                ->where('reviewCases.0.question.lecturer', $this->lecturer->name)
                ->where('workspaceNotifications.count', 1)
                ->where('workspaceNotifications.items.0.title', 'Question awaiting review')
                ->where('workspaceNotifications.items.0.href', '/moderator/dashboard'));

        $reviewCase = DB::table('review_cases')
            ->where('target_question_revision_id', $question->current_revision_id)
            ->first();
        $this->post("/moderator/review-cases/{$reviewCase->id}", [
            'decision' => 'revision_requested',
            'feedback' => 'Please clarify the expected answer.',
        ])
            ->assertRedirect('/moderator/dashboard')
            ->assertSessionHas('success', 'Moderation decision recorded.');

        $this->assertSame('revision_requested', $question->fresh()->status);
        $this->assertDatabaseHas('review_cases', ['id' => $reviewCase->id, 'status' => 'completed']);
        $this->assertDatabaseHas('review_decisions', [
            'review_case_id' => $reviewCase->id,
            'moderator_id' => $moderator->id,
            'decision' => 'revision_requested',
            'feedback_comments' => 'Please clarify the expected answer.',
            'is_private_note' => false,
        ]);
        $this->actingAs($this->lecturer)
            ->get('/lecturer/questions')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('questions.data.0.moderationFeedback.decision', 'revision_requested')
                ->where('questions.data.0.moderationFeedback.comments', 'Please clarify the expected answer.')
                ->where('questions.data.0.canSubmit', true)
                ->where('workspaceNotifications.count', 1)
                ->where('workspaceNotifications.items.0.title', 'Question revision requested')
                ->where('workspaceNotifications.items.0.href', '/lecturer/questions/'.$question->id));
    }

    public function test_question_bank_statistics_count_only_the_signed_in_lecturers_questions_by_status(): void
    {
        $this->actingAs($this->lecturer);

        foreach (['approved', 'pending', 'rejected'] as $status) {
            app(\App\Services\QuestionService::class)->createQuestion(
                [
                    'course_id' => $this->course->id,
                    'author_id' => $this->lecturer->id,
                    'status' => $status,
                ],
                ['prompt_text' => "A {$status} question.", 'default_marks' => 2],
            );
        }

        $otherLecturer = User::create([
            'name' => 'anotherlecturer',
            'email' => 'another.lecturer@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        app(\App\Services\QuestionService::class)->createQuestion(
            [
                'course_id' => $this->course->id,
                'author_id' => $otherLecturer->id,
                'status' => 'approved',
            ],
            ['prompt_text' => 'Another lecturer approved question.', 'default_marks' => 2],
        );

        $this->get('/lecturer/questions')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('statistics', [
                    'total' => 3,
                    'approved' => 1,
                    'pending' => 1,
                    'rejected' => 1,
                ]));
    }

    public function test_question_bank_search_matches_current_question_text(): void
    {
        $this->actingAs($this->lecturer);
        $question = $this->createQuestion('Explain formative assessment.');

        $this->get('/lecturer/questions?search=formative')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Questions/Index')
                ->has('questions.data', 1)
                ->where('questions.data.0.id', $question->id));
    }

    public function test_question_bank_filters_by_course_type_difficulty_topic_and_clo(): void
    {
        $this->actingAs($this->lecturer);
        $type = QuestionType::create(['code' => 'STRUCTURED', 'name' => 'Structured']);
        $matching = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $this->lecturer->id],
            [
                'question_type_id' => $type->id,
                'prompt_text' => 'Specific filtered question.',
                'default_marks' => 4,
                'difficulty_level' => 'Hard',
            ],
            [$this->clo->id],
            [$this->topic->id],
        );
        $this->createQuestion('Different question.');

        $this->get("/lecturer/questions?course_id={$this->course->id}&question_type_id={$type->id}&difficulty=Hard&topic_id={$this->topic->id}&clo_id={$this->clo->id}&search=Specific")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('questions.data', 1)
                ->where('questions.data.0.id', $matching->id)
                ->where('questions.data.0.course.id', $this->course->id)
                ->where('questions.data.0.course.title', 'Assessment Design')
                ->where('questions.data.0.questionType', 'Structured')
                ->where('questions.data.0.difficulty', 'Hard')
                ->where('questions.data.0.topic', $this->topic->name)
                ->where('questions.data.0.clo', $this->clo->code));
    }

    public function test_question_bank_lists_questions_shared_with_the_authenticated_lecturer_as_read_only(): void
    {
        $this->actingAs($this->lecturer);
        $owner = User::create([
            'name' => 'sharedowner',
            'email' => 'shared.owner@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        $sharedQuestion = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $owner->id],
            [
                'prompt_text' => 'Shared draft prompt.',
                'suggested_answer' => 'Restricted answer content.',
                'marking_scheme' => 'Restricted marking scheme.',
                'default_marks' => 3,
            ],
        );
        DB::table('question_participations')->insert([
            'question_id' => $sharedQuestion->id,
            'user_id' => $this->lecturer->id,
            'participation_role' => 'contributor',
            'created_at' => now(),
        ]);
        DB::table('question_revision_options')->insert([
            'question_revision_id' => $sharedQuestion->currentRevision->id,
            'sequence_order' => 1,
            'option_text' => 'Visible answer choice',
            'is_correct' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $privateQuestion = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $owner->id],
            ['prompt_text' => 'Unshared private prompt.', 'default_marks' => 2],
        );

        $this->get('/lecturer/questions')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('questions.data', 1)
                ->where('questions.data.0.id', $sharedQuestion->id)
                ->where('questions.data.0.owner', 'sharedowner')
                ->where('questions.data.0.isOwner', false)
                ->where('questions.data.0.canEdit', false)
                ->where('questions.data.0.canDelete', false));
        $this->get('/lecturer/questions?only_mine=1')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('questions.data', 1)
                ->where('questions.data.0.id', $sharedQuestion->id));

        $this->get("/lecturer/questions/{$sharedQuestion->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('question.revision.prompt', 'Shared draft prompt.')
                ->where('question.revision.suggestedAnswer', null)
                ->where('question.revision.markingScheme', null)
                ->where('question.revision.options.0.text', 'Visible answer choice')
                ->where('question.revision.options.0.isCorrect', false)
                ->where('question.isOwner', false));

        $this->get("/lecturer/questions/{$privateQuestion->id}")->assertNotFound();
        $this->get("/lecturer/questions/{$sharedQuestion->id}/edit")->assertNotFound();
        $this->put("/lecturer/questions/{$sharedQuestion->id}", [
            'course_id' => $this->course->id,
            'prompt_text' => 'Unauthorized update.',
            'default_marks' => 1,
        ])->assertNotFound();
        $this->delete("/lecturer/questions/{$sharedQuestion->id}")->assertNotFound();
    }

    public function test_add_question_form_includes_course_academic_metadata_and_question_types(): void
    {
        $questionType = QuestionType::create([
            'code' => 'ESSAY',
            'name' => 'Essay',
        ]);

        $this->actingAs($this->lecturer)
            ->get('/lecturer/questions/create')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Examinations/Create')
                ->where('courses.0.id', $this->course->id)
                ->where('courses.0.code', $this->course->code)
                ->where('questionTypes.0.id', $questionType->id)
                ->where('questionTypes.0.key', 'essay'));
    }

    public function test_lecturer_can_submit_multiple_questions_for_moderation_from_the_question_builder(): void
    {
        $multipleChoice = QuestionType::create([
            'code' => 'MCQ',
            'name' => 'Multiple Choice',
        ]);
        $essay = QuestionType::create([
            'code' => 'ESSAY',
            'name' => 'Essay',
        ]);

        $this->actingAs($this->lecturer)
            ->post('/lecturer/questions/drafts', [
                'department_id' => 'unassigned',
                'course_id' => $this->course->id,
                'questions' => [
                    [
                        'type' => 'multiple_choice',
                        'prompt_text' => '<p>Choose the correct answer.</p>',
                        'default_marks' => 2,
                        'clo_id' => $this->clo->id,
                        'topic_id' => $this->topic->id,
                        'difficulty_level' => 'Easy',
                        'options' => ['First answer', 'Second answer'],
                        'correct_option' => 1,
                    ],
                    [
                        'type' => 'essay',
                        'prompt_text' => '<p>Explain the concept.</p>',
                        'suggested_answer' => '<p>Sample answer.</p>',
                        'default_marks' => 5,
                        'clo_id' => $this->clo->id,
                        'topic_id' => $this->topic->id,
                        'difficulty_level' => 'Medium',
                        'options' => [],
                        'correct_option' => null,
                    ],
                ],
            ])
            ->assertRedirect('/lecturer/questions')
            ->assertSessionHas('success', '2 question(s) submitted to the moderator for review.');

        $questions = Question::query()->with('currentRevision')->orderBy('id')->get();
        $this->assertCount(2, $questions);
        $this->assertSame($this->lecturer->id, $questions[0]->author_id);
        $this->assertSame($this->course->id, $questions[0]->course_id);
        $this->assertSame('pending', $questions[0]->status);
        $this->assertSame('pending', $questions[1]->status);
        $this->assertSame($multipleChoice->id, $questions[0]->currentRevision->question_type_id);
        $this->assertSame('Easy', $questions[0]->currentRevision->difficulty_level);
        $this->assertDatabaseHas('question_revision_options', [
            'question_revision_id' => $questions[0]->currentRevision->id,
            'option_text' => 'Second answer',
            'is_correct' => true,
        ]);
        $this->assertDatabaseHas('question_revision_clos', [
            'question_revision_id' => $questions[0]->currentRevision->id,
            'clo_id' => $this->clo->id,
        ]);
        $this->assertDatabaseHas('question_revision_topics', [
            'question_revision_id' => $questions[0]->currentRevision->id,
            'topic_id' => $this->topic->id,
        ]);
        $this->assertSame($essay->id, $questions[1]->currentRevision->question_type_id);
        $this->assertSame('<p>Sample answer.</p>', $questions[1]->currentRevision->suggested_answer);
        $this->assertDatabaseCount('review_cases', 2);
    }

    public function test_question_builder_requires_clo_topic_and_difficulty_before_submission(): void
    {
        QuestionType::create(['code' => 'ESSAY', 'name' => 'Essay']);
        $question = [
            'type' => 'essay',
            'prompt_text' => '<p>Explain the concept.</p>',
            'default_marks' => 5,
            'clo_id' => $this->clo->id,
            'topic_id' => $this->topic->id,
            'difficulty_level' => 'Medium',
        ];

        foreach (['clo_id', 'topic_id', 'difficulty_level'] as $requiredField) {
            $questionWithoutField = $question;
            unset($questionWithoutField[$requiredField]);

            $this->actingAs($this->lecturer)
                ->from('/lecturer/questions/create')
                ->post('/lecturer/questions/drafts', [
                    'department_id' => 'unassigned',
                    'course_id' => $this->course->id,
                    'questions' => [$questionWithoutField],
                ])
                ->assertRedirect('/lecturer/questions/create')
                ->assertSessionHasErrors("questions.0.{$requiredField}");
        }

        $this->assertDatabaseCount('questions', 0);
    }

    public function test_question_builder_revision_requires_clo_topic_and_difficulty(): void
    {
        $type = QuestionType::create(['code' => 'ESSAY', 'name' => 'Essay']);
        $question = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $this->lecturer->id, 'status' => 'draft'],
            [
                'question_type_id' => $type->id,
                'prompt_text' => '<p>Original prompt.</p>',
                'default_marks' => 5,
                'difficulty_level' => 'Easy',
            ],
            [$this->clo->id],
            [$this->topic->id],
        );
        $revision = [
            'type' => 'essay',
            'prompt_text' => '<p>Updated prompt.</p>',
            'default_marks' => 6,
            'clo_id' => $this->clo->id,
            'topic_id' => $this->topic->id,
            'difficulty_level' => 'Hard',
        ];

        foreach (['clo_id', 'topic_id', 'difficulty_level'] as $requiredField) {
            $revisionWithoutField = $revision;
            unset($revisionWithoutField[$requiredField]);

            $this->actingAs($this->lecturer)
                ->from("/lecturer/questions/{$question->id}/edit")
                ->post("/lecturer/questions/{$question->id}/draft", [
                    '_method' => 'put',
                    'department_id' => 'unassigned',
                    'course_id' => $this->course->id,
                    'questions' => [$revisionWithoutField],
                ])
                ->assertSessionHasErrors("questions.0.{$requiredField}");
        }

        $this->assertDatabaseCount('question_revisions', 1);
        $this->assertSame('draft', $question->fresh()->status);
    }

    public function test_question_builder_edit_submits_multiple_choice_changes_as_a_new_revision(): void
    {
        $type = QuestionType::create(['code' => 'MCQ', 'name' => 'Multiple Choice']);
        $this->actingAs($this->lecturer);
        Storage::fake('local');
        $question = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $this->lecturer->id],
            [
                'question_type_id' => $type->id,
                'prompt_text' => '<p>Original prompt.</p>',
                'default_marks' => 2,
                'difficulty_level' => 'Easy',
            ],
            [$this->clo->id],
            [$this->topic->id],
        );
        DB::table('question_revision_options')->insert([
            [
                'question_revision_id' => $question->currentRevision->id,
                'sequence_order' => 1,
                'option_text' => 'Old correct answer',
                'is_correct' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'question_revision_id' => $question->currentRevision->id,
                'sequence_order' => 2,
                'option_text' => 'Old distractor',
                'is_correct' => false,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);
        $originalRevisionId = $question->currentRevision->id;
        $filename = str_repeat('a', 32).'.png';
        Storage::disk('local')->put("question-images/{$question->id}/{$filename}", 'image');
        $promptWithImage = "<p>Updated prompt.</p><p><img src=\"/lecturer/question-images/{$question->id}/{$filename}\" alt=\"question image\"></p>";

        $this->get("/lecturer/questions/{$question->id}/edit")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('question.type', 'multiple_choice')
                ->where('question.options.0.text', 'Old correct answer')
                ->where('question.options.0.is_correct', true));

        $this->post("/lecturer/questions/{$question->id}/draft", [
            '_method' => 'put',
            'department_id' => 'unassigned',
            'course_id' => $this->course->id,
            'questions' => [[
                'type' => 'multiple_choice',
                'prompt_text' => $promptWithImage,
                'default_marks' => '4',
                'clo_id' => $this->clo->id,
                'topic_id' => $this->topic->id,
                'difficulty_level' => 'Hard',
                'options' => ['Updated correct answer', 'Updated distractor'],
                'correct_option' => 0,
            ]],
        ])
            ->assertRedirect("/lecturer/questions/{$question->id}")
            ->assertSessionHas('success', 'Question submitted to the moderator for review.');

        $question->refresh()->load('currentRevision');
        $this->assertSame('pending', $question->status);
        $this->assertSame(2, $question->currentRevision->revision_number);
        $this->assertStringContainsString($promptWithImage, $question->currentRevision->prompt_text);
        Storage::disk('local')->assertExists("question-images/{$question->id}/{$filename}");
        $this->assertSame('Hard', $question->currentRevision->difficulty_level);
        $this->assertSame(
            ['Updated correct answer', 'Updated distractor'],
            $question->currentRevision->options()->orderBy('sequence_order')->pluck('option_text')->all(),
        );
        $this->assertDatabaseHas('question_revision_options', [
            'question_revision_id' => $question->currentRevision->id,
            'option_text' => 'Updated correct answer',
            'is_correct' => true,
        ]);
        $this->assertDatabaseHas('question_revision_options', [
            'question_revision_id' => $originalRevisionId,
            'option_text' => 'Old correct answer',
            'is_correct' => true,
        ]);
        $this->assertDatabaseCount('question_revisions', 2);
        $this->assertDatabaseCount('review_cases', 1);
    }

    public function test_question_builder_rejects_a_course_outside_the_selected_department(): void
    {
        $department = Department::create([
            'code' => 'OTHER',
            'name' => 'Another department',
        ]);
        $questionType = QuestionType::create([
            'code' => 'ESSAY',
            'name' => 'Essay',
        ]);

        $this->actingAs($this->lecturer)
            ->from('/lecturer/questions/create')
            ->post('/lecturer/questions/drafts', [
                'department_id' => $department->id,
                'course_id' => $this->course->id,
                'questions' => [[
                    'type' => 'essay',
                    'prompt_text' => '<p>Question prompt.</p>',
                    'default_marks' => 1,
                    'options' => [],
                    'correct_option' => null,
                ]],
            ])
            ->assertRedirect('/lecturer/questions/create')
            ->assertSessionHasErrors('course_id');

        $this->assertDatabaseCount('questions', 0);
    }

    public function test_lecturer_can_create_a_draft_question_with_initial_revision_and_metadata(): void
    {
        $this->actingAs($this->lecturer)
            ->post('/lecturer/questions', [
                'course_id' => $this->course->id,
                'prompt_text' => 'Explain formative assessment.',
                'suggested_answer' => 'It provides feedback during learning.',
                'marking_scheme' => 'Award marks for definition and example.',
                'default_marks' => '5.00',
                'section' => 'A',
                'question_number' => '1(a)',
                'difficulty_level' => 'Medium',
                'topic_ids' => [$this->topic->id],
                'clo_ids' => [$this->clo->id],
            ])
            ->assertRedirect('/lecturer/questions')
            ->assertSessionHas('success', 'Question saved as a draft.');

        $question = Question::with('currentRevision')->firstOrFail();

        $this->assertSame($this->lecturer->id, $question->author_id);
        $this->assertSame($this->course->id, $question->course_id);
        $this->assertSame('draft', $question->status);
        $this->assertSame('Explain formative assessment.', $question->currentRevision->prompt_text);
        $this->assertSame('5.00', $question->currentRevision->default_marks);
        $this->assertSame('Medium', $question->currentRevision->difficulty_level);
        $this->assertSame('A', $question->currentRevision->section);
        $this->assertSame('1(a)', $question->currentRevision->question_number);
        $this->assertSame($this->lecturer->id, $question->currentRevision->created_by);
        $this->assertSame([$this->clo->id], $question->currentRevision->clos()->pluck('clos.id')->all());
        $this->assertSame([$this->topic->id], $question->currentRevision->topics()->pluck('topics.id')->all());
    }

    public function test_question_prompt_preserves_inline_mathml_equations(): void
    {
        $prompt = 'Find the value of <math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><mn>2</mn><mn>3</mn></mfrac></math>.';

        $this->actingAs($this->lecturer)
            ->post('/lecturer/questions', [
                'course_id' => $this->course->id,
                'prompt_text' => $prompt,
                'default_marks' => 2,
            ])
            ->assertRedirect('/lecturer/questions');

        $this->assertDatabaseHas('question_revisions', [
            'prompt_text' => $prompt,
        ]);
    }

    public function test_question_creation_rejects_more_than_one_topic_or_clo(): void
    {
        $additionalTopic = Topic::create([
            'course_id' => $this->course->id,
            'code' => 'TOPIC2',
            'name' => 'Assessment evidence',
        ]);
        $additionalClo = Clo::create([
            'course_id' => $this->course->id,
            'code' => 'CLO2',
            'description' => 'Design assessment activities.',
        ]);

        $this->actingAs($this->lecturer)
            ->from('/lecturer/questions/create')
            ->post('/lecturer/questions', [
                'course_id' => $this->course->id,
                'prompt_text' => 'A valid prompt.',
                'default_marks' => 4,
                'topic_ids' => [$this->topic->id, $additionalTopic->id],
                'clo_ids' => [$this->clo->id, $additionalClo->id],
            ])
            ->assertRedirect('/lecturer/questions/create')
            ->assertSessionHasErrors(['topic_ids', 'clo_ids']);

        $this->assertDatabaseCount('questions', 0);
    }

    public function test_created_question_is_persisted_and_visible_in_the_question_bank(): void
    {
        $prompt = 'Describe the purpose of formative assessment.';

        $this->actingAs($this->lecturer)
            ->post('/lecturer/questions', [
                'course_id' => $this->course->id,
                'prompt_text' => $prompt,
                'default_marks' => '4.00',
                'topic_ids' => [$this->topic->id],
                'clo_ids' => [$this->clo->id],
            ])
            ->assertRedirect('/lecturer/questions')
            ->assertSessionHas('success', 'Question saved as a draft.');

        $question = Question::with('currentRevision')
            ->where('author_id', $this->lecturer->id)
            ->where('course_id', $this->course->id)
            ->firstOrFail();

        $this->assertDatabaseHas('questions', [
            'id' => $question->id,
            'course_id' => $this->course->id,
            'author_id' => $this->lecturer->id,
            'status' => 'draft',
            'current_revision_id' => $question->current_revision_id,
        ]);
        $this->assertDatabaseHas('question_revisions', [
            'id' => $question->currentRevision->id,
            'question_id' => $question->id,
            'prompt_text' => $prompt,
        ]);

        $this->get('/lecturer/questions')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Questions/Index')
                ->has('questions.data', 1)
                ->where('questions.data.0.id', $question->id)
                ->where('questions.data.0.prompt', $prompt)
                ->where('questions.data.0.course.code', $this->course->code));
    }

    public function test_lecturer_can_view_owned_question_details(): void
    {
        $this->actingAs($this->lecturer);
        $question = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $this->lecturer->id],
            [
                'prompt_text' => 'Explain valid assessment evidence.',
                'suggested_answer' => 'Evidence demonstrates achievement.',
                'marking_scheme' => 'Award marks for a definition.',
                'default_marks' => 3,
                'section' => 'C',
                'question_number' => '3(b)',
                'created_by' => $this->lecturer->id,
            ],
            [$this->clo->id],
            [$this->topic->id]
        );

        $this->get("/lecturer/questions/{$question->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Questions/Show')
                ->where('question.id', $question->id)
                ->where('question.course.code', $this->course->code)
                ->where('question.revision.prompt', 'Explain valid assessment evidence.')
                ->where('question.revision.section', 'C')
                ->where('question.revision.questionNumber', '3(b)')
                ->where('question.revision.suggestedAnswer', 'Evidence demonstrates achievement.')
                ->where('question.revision.markingScheme', 'Award marks for a definition.')
                ->where('question.revision.topics.0', $this->topic->name)
                ->where('question.revision.clos.0.code', $this->clo->code));
    }

    public function test_lecturer_can_edit_owned_question_and_previous_revision_is_preserved(): void
    {
        $this->actingAs($this->lecturer);
        $question = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $this->lecturer->id],
            [
                'prompt_text' => 'Original question prompt.',
                'suggested_answer' => 'Original suggested answer.',
                'marking_scheme' => 'Original marking scheme.',
                'default_marks' => 2,
                'difficulty_level' => 'Easy',
                'created_by' => $this->lecturer->id,
            ],
            [$this->clo->id],
            [$this->topic->id]
        );

        $this->get("/lecturer/questions/{$question->id}/edit")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Examinations/Create')
                ->where('question.id', $question->id)
                ->where('question.prompt_text', 'Original question prompt.')
                ->where('question.course_id', $this->course->id)
                ->where('question.difficulty_level', 'Easy')
                ->where('question.topic_id', (string) $this->topic->id)
                ->where('question.clo_id', (string) $this->clo->id));

        $this->put("/lecturer/questions/{$question->id}", [
            'course_id' => $this->course->id,
            'prompt_text' => 'Updated question prompt.',
            'suggested_answer' => 'Updated suggested answer.',
            'marking_scheme' => 'Updated marking scheme.',
            'default_marks' => '5.00',
            'section' => 'B',
            'question_number' => '2(c)(ii)',
            'difficulty_level' => 'Hard',
            'topic_ids' => [$this->topic->id],
            'clo_ids' => [$this->clo->id],
        ])
            ->assertRedirect("/lecturer/questions/{$question->id}")
            ->assertSessionHas('success', 'Question updated.');

        $question->refresh()->load('currentRevision');
        $this->assertSame($this->lecturer->id, $question->author_id);
        $this->assertSame('draft', $question->status);
        $this->assertSame(2, $question->currentRevision->revision_number);
        $this->assertSame('Updated question prompt.', $question->currentRevision->prompt_text);
        $this->assertSame('Updated suggested answer.', $question->currentRevision->suggested_answer);
        $this->assertSame('Updated marking scheme.', $question->currentRevision->marking_scheme);
        $this->assertSame('5.00', $question->currentRevision->default_marks);
        $this->assertSame('B', $question->currentRevision->section);
        $this->assertSame('2(c)(ii)', $question->currentRevision->question_number);
        $this->assertSame('Hard', $question->currentRevision->difficulty_level);
        $this->assertSame([$this->clo->id], $question->currentRevision->clos()->pluck('clos.id')->all());
        $this->assertSame([$this->topic->id], $question->currentRevision->topics()->pluck('topics.id')->all());
        $this->assertDatabaseHas('question_revisions', [
            'question_id' => $question->id,
            'revision_number' => 1,
            'prompt_text' => 'Original question prompt.',
            'suggested_answer' => 'Original suggested answer.',
        ]);
        $this->assertDatabaseCount('question_revisions', 2);

        $this->get('/lecturer/questions')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('questions.data.0.prompt', 'Updated question prompt.'));
    }

    public function test_lecturer_cannot_view_or_edit_another_lecturers_question(): void
    {
        $this->actingAs($this->lecturer);
        $otherLecturer = User::create([
            'name' => 'anotherlecturer',
            'email' => 'another.lecturer@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        $question = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $otherLecturer->id],
            ['prompt_text' => 'Private question prompt.', 'default_marks' => 2]
        );

        $this->get("/lecturer/questions/{$question->id}")->assertNotFound();
        $this->get("/lecturer/questions/{$question->id}/edit")->assertNotFound();
        $this->post("/lecturer/questions/{$question->id}/draft", [
            '_method' => 'put',
        ])->assertNotFound();
        $this->put("/lecturer/questions/{$question->id}", [
            'course_id' => $this->course->id,
            'prompt_text' => 'Attempted unauthorized edit.',
            'default_marks' => 2,
        ])->assertNotFound();
        $this->delete("/lecturer/questions/{$question->id}")->assertNotFound();

        $question->refresh()->load('currentRevision');
        $this->assertSame('Private question prompt.', $question->currentRevision->prompt_text);
        $this->assertDatabaseCount('question_revisions', 1);
    }

    public function test_question_creation_rejects_academic_metadata_from_a_different_course(): void
    {
        $otherCourse = Course::create(['code' => 'EQMS202', 'title' => 'Other course']);
        $foreignTopic = Topic::create([
            'course_id' => $otherCourse->id,
            'name' => 'Other course topic',
        ]);

        $this->actingAs($this->lecturer)
            ->from('/lecturer/questions/create')
            ->post('/lecturer/questions', [
                'course_id' => $this->course->id,
                'prompt_text' => 'A valid prompt.',
                'default_marks' => 4,
                'topic_ids' => [$foreignTopic->id],
            ])
            ->assertRedirect('/lecturer/questions/create')
            ->assertSessionHasErrors('topic_ids.0');

        $this->assertDatabaseCount('questions', 0);
    }

    public function test_question_creation_rejects_missing_prompt_and_invalid_marks_without_persisting(): void
    {
        $this->actingAs($this->lecturer)
            ->from('/lecturer/questions/create')
            ->post('/lecturer/questions', [
                'course_id' => $this->course->id,
                'prompt_text' => '',
                'default_marks' => 0,
                'difficulty_level' => 'Moderate',
            ])
            ->assertRedirect('/lecturer/questions/create')
            ->assertSessionHasErrors(['prompt_text', 'default_marks', 'difficulty_level']);

        $this->assertDatabaseCount('questions', 0);
    }

    public function test_owner_can_delete_unused_question_and_archives_a_question_used_in_a_paper(): void
    {
        $this->actingAs($this->lecturer);
        $unusedQuestion = $this->createQuestion('Unused question.');
        $this->delete("/lecturer/questions/{$unusedQuestion->id}")
            ->assertRedirect('/lecturer/questions')
            ->assertSessionHas('success', 'Question deleted.');
        $this->assertDatabaseMissing('questions', ['id' => $unusedQuestion->id]);

        $usedQuestion = $this->createQuestion('Question used in a paper.');
        $examinationId = DB::table('examinations')->insertGetId([
            'course_id' => $this->course->id,
            'title' => 'Question bank deletion test',
            'creator_id' => $this->lecturer->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $examinationRevisionId = DB::table('examination_revisions')->insertGetId([
            'examination_id' => $examinationId,
            'revision_number' => 1,
            'created_by' => $this->lecturer->id,
            'created_at' => now(),
        ]);
        $sectionId = DB::table('examination_sections')->insertGetId([
            'examination_revision_id' => $examinationRevisionId,
            'section_code' => 'A',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('question_selections')->insert([
            'examination_section_id' => $sectionId,
            'question_revision_id' => $usedQuestion->currentRevision->id,
            'sequence_order' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->get('/lecturer/questions')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('questions.data.0.paperCount', 1)
                ->where('questions.data.0.canDelete', false));
        $this->delete("/lecturer/questions/{$usedQuestion->id}")
            ->assertRedirect('/lecturer/questions')
            ->assertSessionHas('success', 'Question removed from the bank. Linked examination papers and review history are preserved.');
        $this->assertDatabaseHas('questions', [
            'id' => $usedQuestion->id,
            'status' => 'deleted',
        ]);
        $this->assertDatabaseHas('question_selections', [
            'question_revision_id' => $usedQuestion->currentRevision->id,
        ]);
    }

    public function test_non_lecturer_cannot_access_question_bank_or_create_questions(): void
    {
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $admin = User::create([
            'name' => 'questionadmin',
            'email' => 'question.admin@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $admin->id, 'role_id' => $adminRole->id]);

        $this->actingAs($admin)->get('/lecturer/questions')->assertForbidden();
        $this->actingAs($admin)->post('/lecturer/questions', [])->assertForbidden();
        $this->actingAs($admin)->delete('/lecturer/questions/1')->assertForbidden();
        $this->assertDatabaseCount('questions', 0);
    }

    private function createQuestion(string $prompt): Question
    {
        return app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $this->lecturer->id],
            ['prompt_text' => $prompt, 'default_marks' => 5]
        );
    }
}
