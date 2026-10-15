<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Clo;
use App\Models\Department;
use App\Models\Examination;
use App\Models\Question;
use App\Models\QuestionType;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\Topic;
use App\Models\User;
use App\Services\QuestionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class LecturerExaminationBuilderTest extends TestCase
{
    use RefreshDatabase;

    private User $lecturer;

    private Course $course;

    private QuestionType $multipleChoiceType;

    private QuestionType $essayType;

    protected function setUp(): void
    {
        parent::setUp();

        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $this->lecturer = User::create([
            'name' => 'examlecturer',
            'email' => 'exam.lecturer@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $this->lecturer->id, 'role_id' => $lecturerRole->id]);
        $this->course = Course::create(['code' => 'EXAM101', 'title' => 'Assessment Practice']);
        $this->multipleChoiceType = QuestionType::create(['code' => 'MCQ', 'name' => 'Multiple Choice Question']);
        $this->essayType = QuestionType::create(['code' => 'ESSAY', 'name' => 'Essay']);
    }

    public function test_lecturer_can_open_builder_with_courses_and_supported_question_types(): void
    {
        $department = Department::create([
            'code' => 'CS',
            'name' => 'Computer Science',
        ]);
        $this->course->update(['department_id' => $department->id]);

        $this->actingAs($this->lecturer)
            ->get('/lecturer/questions/create')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Examinations/Create')
                ->where('departments.0.name', 'Computer Science')
                ->where('courses.0.id', $this->course->id)
                ->where('courses.0.department_id', $department->id)
                ->where('courses.0.code', 'EXAM101')
                ->where('questionTypes.0.key', 'multiple_choice')
                ->where('questionTypes.1.key', 'essay'));
    }

    public function test_legacy_builder_url_redirects_to_the_add_question_entry_point(): void
    {
        $this->actingAs($this->lecturer)
            ->get('/lecturer/examinations/create')
            ->assertRedirect('/lecturer/questions/create');
    }

    public function test_lecturer_can_save_a_paper_with_ordered_multiple_choice_and_essay_questions(): void
    {
        $this->actingAs($this->lecturer)
            ->post('/lecturer/examinations', $this->validPaper())
            ->assertRedirect('/lecturer/questions')
            ->assertSessionHas('success');

        $examination = Examination::with(['currentRevision.sections.questionSelections.questionRevision'])
            ->firstOrFail();
        $this->assertSame($this->lecturer->id, $examination->creator_id);
        $this->assertSame($this->course->id, $examination->course_id);
        $this->assertSame('End of Semester Examination', $examination->title);
        $this->assertSame('2026-12-05', $examination->examination_date);
        $this->assertSame('09:00', $examination->examination_time);
        $this->assertSame('Exam Hall 2', $examination->venue);
        $this->assertNull($examination->currentRevision->instructions_text);
        $this->assertSame(150, $examination->currentRevision->duration_minutes);
        $this->assertSame('10.00', $examination->currentRevision->total_marks);
        $this->assertDatabaseCount('questions', 2);
        $this->assertDatabaseCount('question_revisions', 2);
        $this->assertDatabaseCount('question_selections', 2);

        $selections = $examination->currentRevision->sections->first()->questionSelections;
        $this->assertSame([1, 2], $selections->pluck('sequence_order')->all());
        $firstRevision = $selections[0]->questionRevision;
        $this->assertSame('1', $firstRevision->question_number);
        $this->assertSame($this->multipleChoiceType->id, $firstRevision->question_type_id);
        $this->assertSame('4.00', $firstRevision->default_marks);
        $this->assertSame('Easy', $firstRevision->difficulty_level);
        $this->assertDatabaseHas('question_revision_options', [
            'question_revision_id' => $firstRevision->id,
            'sequence_order' => 1,
            'option_text' => 'A correct response',
            'is_correct' => true,
        ]);
        $this->assertDatabaseHas('question_revision_options', [
            'question_revision_id' => $firstRevision->id,
            'sequence_order' => 2,
            'option_text' => 'A distractor',
            'is_correct' => false,
        ]);

        $secondRevision = $selections[1]->questionRevision;
        $this->assertSame('2', $secondRevision->question_number);
        $this->assertSame($this->essayType->id, $secondRevision->question_type_id);
        $this->assertSame('6.00', $secondRevision->default_marks);
        $this->assertSame('Hard', $secondRevision->difficulty_level);
        $this->assertSame('<p>Sample answer</p>', $secondRevision->suggested_answer);
        $this->assertNull($secondRevision->marking_scheme);
        $this->assertDatabaseCount('question_revision_options', 2);
    }

    public function test_builder_shows_course_clos_and_topics_and_saves_selected_metadata(): void
    {
        $clo = Clo::create([
            'course_id' => $this->course->id,
            'code' => 'CLO1',
            'description' => 'Apply core concepts.',
        ]);
        $topic = Topic::create([
            'course_id' => $this->course->id,
            'code' => 'TOPIC1',
            'name' => 'Foundations',
            'sequence_order' => 1,
        ]);

        $this->actingAs($this->lecturer)
            ->get('/lecturer/questions/create')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('courses.0.clos.0.code', 'CLO1')
                ->where('courses.0.topics.0.name', 'Foundations'));

        $payload = $this->validPaper();
        $payload['questions'][0]['clo_id'] = $clo->id;
        $payload['questions'][0]['topic_id'] = $topic->id;

        $this->actingAs($this->lecturer)
            ->post('/lecturer/examinations', $payload)
            ->assertRedirect('/lecturer/questions');

        $revisionId = Question::query()->firstOrFail()->current_revision_id;
        $this->assertDatabaseHas('question_revision_clos', [
            'question_revision_id' => $revisionId,
            'clo_id' => $clo->id,
        ]);
        $this->assertDatabaseHas('question_revision_topics', [
            'question_revision_id' => $revisionId,
            'topic_id' => $topic->id,
        ]);
    }

    public function test_builder_rejects_clos_and_topics_from_a_different_course(): void
    {
        $otherCourse = Course::create(['code' => 'OTHER101', 'title' => 'Other Course']);
        $clo = Clo::create([
            'course_id' => $otherCourse->id,
            'code' => 'CLO1',
            'description' => 'Not part of this course.',
        ]);
        $topic = Topic::create([
            'course_id' => $otherCourse->id,
            'code' => 'TOPIC1',
            'name' => 'Other foundations',
        ]);
        $payload = $this->validPaper();
        $payload['questions'][0]['clo_id'] = $clo->id;
        $payload['questions'][0]['topic_id'] = $topic->id;

        $this->actingAs($this->lecturer)
            ->from('/lecturer/questions/create')
            ->post('/lecturer/examinations', $payload)
            ->assertSessionHasErrors(['questions.0.clo_id', 'questions.0.topic_id']);

        $this->assertDatabaseCount('examinations', 0);
        $this->assertDatabaseCount('questions', 0);
    }

    public function test_save_persists_title_descriptions_and_questions_in_document_order(): void
    {
        $payload = $this->validPaper();
        $payload['instructions_text'] = 'Show your working clearly.';
        $payload['content_blocks'] = [
            ['id' => 'instruction-1', 'type' => 'instruction', 'text' => '<p>Show your working clearly.</p>'],
            ['id' => 'title-1', 'type' => 'title', 'text' => '<p><strong>Part One</strong></p>', 'description' => '<p><em>Answer any two questions in this section.</em></p>'],
            ['id' => 'question-1', 'type' => 'question', 'question_index' => 0],
            ['id' => 'title-2', 'type' => 'title', 'text' => 'Part Two', 'description' => 'Show all working.'],
            ['id' => 'question-2', 'type' => 'question', 'question_index' => 1],
        ];

        $this->actingAs($this->lecturer)
            ->post('/lecturer/examinations', $payload)
            ->assertRedirect('/lecturer/questions');

        $html = (string) \App\Models\ExaminationRevision::query()->value('paper_html');
        $positions = [
            strpos($html, 'Show your working clearly.'),
            strpos($html, 'Part One'),
            strpos($html, 'Answer any two questions in this section.'),
            strpos($html, 'Choose the correct response.'),
            strpos($html, 'Part Two'),
            strpos($html, 'Show all working.'),
            strpos($html, 'Explain your answer.'),
        ];
        $this->assertNotContains(false, $positions);
        $this->assertSame($positions, collect($positions)->sort()->values()->all());
        $this->assertStringContainsString('<strong>Part One</strong>', $html);
        $this->assertStringContainsString('<em>Answer any two questions in this section.</em>', $html);
        $this->assertSame('Show your working clearly.', \App\Models\ExaminationRevision::query()->value('instructions_text'));
    }

    public function test_question_numbers_follow_question_block_order_across_title_and_instruction_blocks(): void
    {
        $payload = $this->validPaper();
        $payload['questions'][] = [
            'type' => 'essay',
            'prompt_text' => '<p>Third prompt</p>',
            'default_marks' => '2',
            'suggested_answer' => '<p>Third answer</p>',
            'image_files' => [],
        ];
        $payload['content_blocks'] = [
            ['id' => 'title-1', 'type' => 'title', 'text' => 'Section One', 'description' => ''],
            ['id' => 'question-1', 'type' => 'question', 'question_index' => 0],
            ['id' => 'instruction-1', 'type' => 'instruction', 'text' => '<p>Work carefully.</p>'],
            ['id' => 'question-2', 'type' => 'question', 'question_index' => 1],
            ['id' => 'title-2', 'type' => 'title', 'text' => 'Section Two', 'description' => ''],
            ['id' => 'question-3', 'type' => 'question', 'question_index' => 2],
        ];

        $this->actingAs($this->lecturer)
            ->post('/lecturer/examinations', $payload)
            ->assertRedirect('/lecturer/questions');

        $revision = \App\Models\ExaminationRevision::with('sections.questionSelections.questionRevision')->firstOrFail();
        $selections = $revision->sections->first()->questionSelections;
        $this->assertSame(['1', '2', '1'], $selections->pluck('questionRevision.question_number')->all());
        $html = (string) $revision->paper_html;
        $this->assertStringContainsString('Section One', $html);
        $this->assertStringContainsString('Work carefully.', $html);
        $this->assertStringContainsString('Section Two', $html);
        $this->assertStringContainsString('<h2>Question 2</h2>', $html);
        $this->assertSame(2, substr_count($html, '<h2>Question 1</h2>'));
    }

    public function test_invalid_content_blocks_cannot_omit_questions(): void
    {
        $payload = $this->validPaper();
        $payload['content_blocks'] = [
            ['id' => 'question-1', 'type' => 'question', 'question_index' => 0],
        ];

        $this->actingAs($this->lecturer)
            ->from('/lecturer/questions/create')
            ->post('/lecturer/examinations', $payload)
            ->assertRedirect('/lecturer/questions/create')
            ->assertSessionHasErrors('content_blocks');

        $this->assertDatabaseCount('examinations', 0);
    }

    public function test_selected_question_images_are_stored_privately_and_served_only_to_the_owner(): void
    {
        Storage::fake('local');
        $token = str_repeat('a', 32);
        $payload = $this->validPaper();
        $payload['questions'] = [[
            'type' => 'essay',
            'prompt_text' => '<p>Interpret this image <img src="eqms-image:'.$token.'" data-eqms-token="'.$token.'" alt="diagram.png"></p>',
            'default_marks' => '2',
            'image_files' => [$token => UploadedFile::fake()->image('diagram.png')],
        ]];

        $this->actingAs($this->lecturer)
            ->post('/lecturer/examinations', $payload)
            ->assertRedirect('/lecturer/questions');

        $question = Question::with('currentRevision')->firstOrFail();
        $prompt = $question->currentRevision->prompt_text;
        $this->assertStringContainsString("/lecturer/question-images/{$question->id}/", $prompt);
        $this->assertStringNotContainsString('eqms-image:', $prompt);
        $filename = basename((string) preg_replace('/.*src="([^"]+)".*/', '$1', $prompt));
        Storage::disk('local')->assertExists("question-images/{$question->id}/{$filename}");
        $this->get("/lecturer/question-images/{$question->id}/{$filename}")
            ->assertOk()
            ->assertHeader('Content-Type', 'image/png');

        $anotherLecturer = $this->createLecturer('otherlecturer', 'other.exam@example.edu');
        $this->actingAs($anotherLecturer)
            ->get("/lecturer/question-images/{$question->id}/{$filename}")
            ->assertNotFound();
    }

    public function test_invalid_exam_times_and_incomplete_mcq_options_do_not_create_records(): void
    {
        $payload = $this->validPaper();
        $payload['end_time'] = '09:00';
        $payload['questions'][0]['options'][1] = '';
        $payload['questions'][0]['correct_option'] = null;
        $payload['questions'][0]['difficulty_level'] = 'Very hard';

        $this->actingAs($this->lecturer)
            ->from('/lecturer/examinations/create')
            ->post('/lecturer/examinations', $payload)
            ->assertRedirect('/lecturer/examinations/create')
            ->assertSessionHasErrors(['end_time', 'questions.0.options', 'questions.0.correct_option', 'questions.0.difficulty_level']);

        $this->assertDatabaseCount('examinations', 0);
        $this->assertDatabaseCount('questions', 0);
        $this->assertDatabaseCount('question_revisions', 0);
    }

    public function test_failed_question_creation_rolls_back_the_paper_and_prior_questions(): void
    {
        $realService = app(QuestionService::class);
        $attempts = 0;
        $service = \Mockery::mock(QuestionService::class);
        $service->shouldReceive('createQuestion')->twice()->andReturnUsing(
            function (...$arguments) use ($realService, &$attempts) {
                $attempts++;
                if ($attempts === 2) {
                    throw new \RuntimeException('Simulated question persistence failure.');
                }

                return $realService->createQuestion(...$arguments);
            },
        );
        $this->app->instance(QuestionService::class, $service);

        $this->actingAs($this->lecturer)->post('/lecturer/examinations', $this->validPaper())->assertServerError();

        $this->assertDatabaseCount('examinations', 0);
        $this->assertDatabaseCount('examination_revisions', 0);
        $this->assertDatabaseCount('examination_sections', 0);
        $this->assertDatabaseCount('question_selections', 0);
        $this->assertDatabaseCount('questions', 0);
        $this->assertDatabaseCount('question_revisions', 0);
    }

    public function test_non_lecturers_cannot_create_an_examination_paper(): void
    {
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Administrator']);
        $admin = $this->createLecturer('paperadmin', 'paper.admin@example.edu', $adminRole);

        $this->actingAs($admin)
            ->get('/lecturer/examinations/create')
            ->assertForbidden();
        $this->actingAs($admin)
            ->post('/lecturer/examinations', $this->validPaper())
            ->assertForbidden();

        $this->assertDatabaseCount('examinations', 0);
        $this->assertDatabaseCount('questions', 0);
    }

    public function test_question_revision_options_are_available_in_the_lecturer_question_detail(): void
    {
        $this->actingAs($this->lecturer)->post('/lecturer/examinations', $this->validPaper());
        $question = Question::with('currentRevision')->firstOrFail();

        $this->actingAs($this->lecturer)
            ->get("/lecturer/questions/{$question->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Questions/Show')
                ->has('question.revision.options', 2)
                ->where('question.revision.options.0.text', 'A correct response')
                ->where('question.revision.options.0.isCorrect', true));
    }

    private function validPaper(): array
    {
        return [
            'title' => 'End of Semester Examination',
            'course_id' => $this->course->id,
            'examination_date' => '2026-12-05',
            'start_time' => '09:00',
            'end_time' => '11:30',
            'venue' => 'Exam Hall 2',
            'questions' => [
                [
                    'type' => 'multiple_choice',
                    'prompt_text' => '<p>Choose the correct response.</p>',
                    'default_marks' => '4',
                    'difficulty_level' => 'Easy',
                    'options' => ['A correct response', 'A distractor'],
                    'correct_option' => 0,
                    'image_files' => [],
                ],
                [
                    'type' => 'essay',
                    'prompt_text' => '<p>Explain your answer.</p>',
                    'default_marks' => '6',
                    'difficulty_level' => 'Hard',
                    'suggested_answer' => '<p>Sample answer</p>',
                    'image_files' => [],
                ],
            ],
        ];
    }

    private function createLecturer(string $name, string $email, ?Role $role = null): User
    {
        $role ??= Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $user = User::create([
            'name' => $name,
            'email' => $email,
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $role->id]);

        return $user;
    }
}
