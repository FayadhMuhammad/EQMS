<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Question;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminPaperBuilderTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $lecturer;
    private Course $course;

    protected function setUp(): void
    {
        parent::setUp();

        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Administrator']);
        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $this->admin = $this->createUser('paperadmin', 'paper.admin@example.edu', $adminRole->id);
        $this->lecturer = $this->createUser('paperlecturer', 'paper.lecturer@example.edu', $lecturerRole->id);
        $this->course = Course::create(['code' => 'PAPER101', 'title' => 'Paper Assembly']);
    }

    public function test_admin_page_lists_current_questions_for_the_selected_course(): void
    {
        $this->actingAs($this->admin);
        $question = $this->createQuestion('Lecturer-authored <p>saved HTML</p>', 5);

        $this->get('/admin/papers')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Papers/Index')
                ->has('courses', 1)
                ->where('courses.0.id', $this->course->id)
                ->where('selectedCourseId', $this->course->id)
                ->has('questions', 1)
                ->where('questions.0.revisionId', $question->current_revision_id)
                ->where('questions.0.promptHtml', 'Lecturer-authored <p>saved HTML</p>')
                ->where('questions.0.author', $this->lecturer->name));
    }

    public function test_admin_page_defaults_to_the_first_course_and_only_lists_lecturer_questions_for_it(): void
    {
        $firstCourse = Course::create(['code' => 'PAPER000', 'title' => 'First Course']);
        $this->createQuestion('Question in the default course', 5);
        $firstCourseQuestion = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $firstCourse->id, 'author_id' => $this->lecturer->id],
            ['prompt_text' => 'Question in the first course', 'default_marks' => 3],
        );
        app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $firstCourse->id, 'author_id' => $this->admin->id],
            ['prompt_text' => 'Administrator-authored question', 'default_marks' => 2],
        );

        $this->actingAs($this->admin)
            ->get('/admin/papers')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('courses', 2)
                ->where('selectedCourseId', $firstCourse->id)
                ->has('questions', 1)
                ->where('questions.0.revisionId', $firstCourseQuestion->current_revision_id)
                ->where('questions.0.courseId', $firstCourse->id)
                ->where('questions.0.author', $this->lecturer->name));
    }

    public function test_admin_page_fetches_questions_for_the_selected_course(): void
    {
        $otherCourse = Course::create(['code' => 'PAPER202', 'title' => 'Other Course']);
        $this->createQuestion('First course question', 5);
        $otherQuestion = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $otherCourse->id, 'author_id' => $this->lecturer->id],
            ['prompt_text' => 'Other course question', 'default_marks' => 3],
        );

        $this->actingAs($this->admin)
            ->get('/admin/papers?course_id='.$otherCourse->id)
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('courses', 2)
                ->where('selectedCourseId', $otherCourse->id)
                ->has('questions', 1)
                ->where('questions.0.revisionId', $otherQuestion->current_revision_id)
                ->where('questions.0.courseId', $otherCourse->id));
    }

    public function test_admin_can_create_and_preview_a_paper_from_lecturer_questions(): void
    {
        $this->actingAs($this->admin);
        config()->set('eqms.pdflatex_bin', '');
        $first = $this->createQuestion('<p>First question</p>', 4);
        $second = $this->createQuestion('<p>Second question</p>', 6);

        $response = $this->post('/admin/papers', [
            'course_id' => $this->course->id,
            'title' => 'Final Examination',
            'session_label' => 'Semester 1',
            'duration_minutes' => 120,
            'instructions_text' => 'Answer all questions.',
            'examination_date' => '2026-11-02',
            'examination_time' => '09:00',
            'venue' => 'Exam Hall A',
            'paper_html' => '<section><h2>Question 1</h2><p>Reviewed content</p></section>',
            'question_revision_ids' => [$first->current_revision_id, $second->current_revision_id],
        ])->assertSessionHas('error');

        $examinationId = DB::table('examinations')->value('id');
        $revisionId = DB::table('examinations')->value('current_revision_id');
        $response->assertRedirect("/admin/papers/{$examinationId}");

        $this->assertDatabaseHas('examinations', [
            'id' => $examinationId,
            'creator_id' => $this->admin->id,
            'status' => 'draft',
            'title' => 'Final Examination',
            'examination_date' => '2026-11-02',
            'examination_time' => '09:00',
            'venue' => 'Exam Hall A',
        ]);
        $this->assertDatabaseHas('examination_revisions', [
            'id' => $revisionId,
            'duration_minutes' => 120,
            'total_marks' => 10,
            'paper_html' => '<h2>Question 1</h2><p>Reviewed content</p>',
        ]);
        $this->assertDatabaseCount('question_selections', 2);
        $this->assertDatabaseHas('render_requests', [
            'examination_revision_id' => $revisionId,
            'request_type' => 'final_pdf',
            'status' => 'failed',
        ]);

        $this->get("/admin/papers/{$examinationId}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Papers/Show')
                ->where('paper.totalMarks', 10)
                ->where('paper.examDate', '2026-11-02')
                ->where('paper.venue', 'Exam Hall A')
                ->where('paper.contentHtml', '<h2>Question 1</h2><p>Reviewed content</p>')
                ->has('paper.sections.0.questions', 2)
                ->where('paper.sections.0.questions.0.promptHtml', '<p>First question</p>'));

        $this->post("/admin/papers/{$examinationId}/generate")
            ->assertRedirect("/admin/papers/{$examinationId}")
            ->assertSessionHas('error');
        $this->assertDatabaseCount('render_requests', 2);
    }

    public function test_paper_content_is_sanitized_before_it_is_saved_for_pdf_generation(): void
    {
        config()->set('services.paper_pdf.pandoc_binary', storage_path('app/missing-pandoc.exe'));
        $question = $this->createQuestion('<p>Question</p>', 5);

        $this->actingAs($this->admin)->post('/admin/papers', [
            'course_id' => $this->course->id,
            'title' => 'Sanitized paper',
            'paper_html' => '<section><p onclick="alert(1)">Safe <script>alert(1)</script><a href="javascript:alert(2)">link</a></p></section>',
            'question_revision_ids' => [$question->current_revision_id],
        ]);

        $this->assertDatabaseHas('examination_revisions', [
            'paper_html' => '<p>Safe <a>link</a></p>',
        ]);
    }

    public function test_successful_pdf_generation_is_listed_with_a_private_download_link(): void
    {
        Storage::fake('local');
        $pdfPath = 'generated-papers/test/revision-1.pdf';
        Storage::disk('local')->put($pdfPath, '%PDF-test');
        $generator = \Mockery::mock(\App\Services\PaperPdfGenerator::class);
        $generator->shouldReceive('generate')->once()->andReturn([
            'disk' => 'local',
            'path' => $pdfPath,
            'size' => 9,
            'sha256' => hash('sha256', '%PDF-test'),
        ]);
        $this->app->instance(\App\Services\PaperPdfGenerator::class, $generator);

        $question = $this->createQuestion('<p>PDF question</p>', 5);
        $this->actingAs($this->admin)->post('/admin/papers', [
            'course_id' => $this->course->id,
            'title' => 'Generated paper',
            'paper_html' => '<h2>Question 1</h2><p>PDF question</p>',
            'question_revision_ids' => [$question->current_revision_id],
        ])->assertRedirect('/admin/papers')
            ->assertSessionHas('success');

        $this->assertDatabaseHas('examinations', [
            'title' => 'Generated paper',
            'status' => 'generated',
        ]);
        $this->assertDatabaseHas('generated_artifacts', [
            'file_path' => $pdfPath,
            'mime_type' => 'application/pdf',
        ]);

        $this->get('/admin/papers')
            ->assertInertia(fn (Assert $page) => $page
                ->where('papers.0.title', 'Generated paper')
                ->where('papers.0.pdfDownloadUrl', '/admin/papers/artifacts/1/download'));
        $this->get(route('admin.papers.artifacts.download', ['artifact' => 1]))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('Content-Disposition', 'attachment; filename="examination-paper-1.pdf"');
        $this->get(route('admin.papers.artifacts.download', ['artifact' => 1, 'inline' => 1]))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('Content-Disposition', 'inline; filename="examination-paper-1.pdf"');

        $this->get('/admin/papers/1')
            ->assertInertia(fn (Assert $page) => $page
                ->where('paper.pdfPreviewUrl', '/admin/papers/artifacts/1/download?inline=1'));
    }

    public function test_admin_cannot_create_a_paper_from_a_question_in_another_course(): void
    {
        $otherCourse = Course::create(['code' => 'PAPER202', 'title' => 'Other Course']);
        $question = app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $otherCourse->id, 'author_id' => $this->lecturer->id],
            ['prompt_text' => 'Wrong course question.', 'default_marks' => 2],
        );

        $this->actingAs($this->admin)
            ->from('/admin/papers')
            ->post('/admin/papers', [
                'course_id' => $this->course->id,
                'title' => 'Invalid paper',
                'paper_html' => '<p>Question</p>',
                'question_revision_ids' => [$question->current_revision_id],
            ])
            ->assertRedirect('/admin/papers')
            ->assertSessionHasErrors('question_revision_ids');

        $this->assertDatabaseCount('examinations', 0);
    }

    public function test_lecturer_cannot_access_admin_papers(): void
    {
        $this->actingAs($this->lecturer)
            ->get('/admin/papers')
            ->assertForbidden();
    }

    public function test_old_lecturer_paper_routes_are_not_available(): void
    {
        $this->actingAs($this->lecturer)
            ->get('/lecturer/papers')
            ->assertNotFound();
    }

    private function createQuestion(string $prompt, int $marks): Question
    {
        return app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $this->lecturer->id],
            ['prompt_text' => $prompt, 'default_marks' => $marks],
        );
    }

    private function createUser(string $name, string $email, int $roleId): User
    {
        $user = User::create([
            'name' => $name,
            'email' => $email,
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $roleId]);
        return $user;
    }
}
