<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Examination;
use App\Models\ExaminationRevision;
use App\Models\LecturerAssignment;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\User;
use App\Services\ModerationService;
use App\Services\QuestionService;
use App\Services\TemplateLayoutSettings;
use App\Services\TemplateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class LecturerAssignmentTest extends TestCase
{
    use RefreshDatabase;

    public function test_moderator_assignment_page_shows_lecturer_names_without_email(): void
    {
        $moderator = $this->createUser('assignmentmoderator', 'moderator');
        $lecturer = $this->createUser('namedlecturer', 'lecturer');
        $course = Course::create(['code' => 'NAME101', 'title' => 'Name Only Course']);
        LecturerAssignment::query()->create([
            'title' => 'Prepare the final examination',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'FINAL EXAMINATION',
            'instructions' => 'Prepare the assigned examination.',
            'status' => 'assigned',
        ]);

        $this->actingAs($moderator)
            ->get(route('moderator.assignments.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Moderator/Assignments')
                ->has('lecturers', 1)
                ->where('lecturers.0.id', $lecturer->id)
                ->where('lecturers.0.name', $lecturer->name)
                ->has('assignments', 1)
                ->where('assignments.0.lecturer', $lecturer->name))
            ->assertDontSee($lecturer->email);
    }

    public function test_moderator_can_assign_a_task_and_only_the_assigned_lecturer_can_start_it(): void
    {
        $moderator = $this->createUser('moderator', 'moderator');
        $lecturer = $this->createUser('assignedlecturer', 'lecturer');
        $otherLecturer = $this->createUser('otherlecturer', 'lecturer');
        $course = Course::create(['code' => 'TASK101', 'title' => 'Assigned Course']);

        $this->actingAs($moderator)
            ->post(route('moderator.assignments.store'), [
                'lecturerId' => $lecturer->id,
                'courseId' => $course->id,
                'examType' => 'FINAL EXAMINATION',
                'instructions' => 'Create a balanced paper using your approved questions.',
                'dueAt' => '2026-12-20',
            ])
            ->assertRedirect(route('moderator.assignments.index'))
            ->assertSessionHas('success', 'Assignment sent to the Lecturer.');

        $assignment = LecturerAssignment::query()->firstOrFail();
        $this->assertSame('FINAL EXAMINATION', $assignment->title);
        $this->assertSame($moderator->id, $assignment->assigned_by);
        $this->assertSame($lecturer->id, $assignment->lecturer_id);

        $this->actingAs($lecturer)
            ->get(route('lecturer.assignments.index'))
            ->assertRedirect(route('lecturer.dashboard'));

        $this->actingAs($otherLecturer)
            ->get(route('lecturer.assignments.index'))
            ->assertRedirect(route('lecturer.dashboard'));
        $this->actingAs($otherLecturer)
            ->post(route('lecturer.assignments.start', $assignment->id))
            ->assertNotFound();

        $this->actingAs($lecturer)
            ->post(route('lecturer.assignments.start', $assignment->id))
            ->assertRedirect(route('lecturer.exam-papers.create', ['assignment' => $assignment->id]));
        $this->assertDatabaseHas('lecturer_assignments', [
            'id' => $assignment->id,
            'status' => 'in_progress',
        ]);

        $this->actingAs($lecturer)
            ->get(route('lecturer.exam-papers.create', ['assignment' => $assignment->id]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/ExamPapers/Edit')
                ->where('assignment.id', $assignment->id)
                ->where('initialState.details.courseId', $course->id)
                ->where('initialState.details.examType', 'FINAL EXAMINATION')
                ->has('courses', 1));

        $this->actingAs($otherLecturer)
            ->get(route('lecturer.exam-papers.create', ['assignment' => $assignment->id]))
            ->assertNotFound();
    }

    public function test_assignment_linked_paper_is_fixed_to_its_assigned_course_and_exam_type(): void
    {
        $lecturer = $this->createUser('paperlecturer', 'lecturer');
        $course = Course::create(['code' => 'TASK202', 'title' => 'Paper Course']);
        $otherCourse = Course::create(['code' => 'OTHER202', 'title' => 'Other Course']);
        $assignment = LecturerAssignment::query()->create([
            'title' => 'Prepare the midterm examination',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'MIDTERM EXAMINATION',
            'instructions' => 'Prepare the paper for the assigned course.',
            'status' => 'in_progress',
        ]);
        $template = app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => 'ASSIGNMENT-PAPER',
                'name' => 'Assignment Paper Template',
                'created_by' => $lecturer->id,
            ],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $lecturer->id,
                'is_approved' => true,
            ],
        );
        $question = app(QuestionService::class)->createQuestion(
            ['course_id' => $course->id, 'author_id' => $lecturer->id, 'status' => 'approved'],
            ['prompt_text' => 'Explain the course learning outcomes.', 'default_marks' => 5],
        );
        $otherQuestion = app(QuestionService::class)->createQuestion(
            ['course_id' => $otherCourse->id, 'author_id' => $lecturer->id, 'status' => 'approved'],
            ['prompt_text' => 'Explain the other course learning outcomes.', 'default_marks' => 5],
        );

        $paperResponse = $this->actingAs($lecturer)
            ->post(route('lecturer.exam-papers.store'), [
                'assignmentId' => $assignment->id,
                'details' => [
                    'courseId' => $course->id,
                    'examType' => 'MIDTERM EXAMINATION',
                    'semesterName' => '',
                    'session' => '',
                    'venue' => '',
                    'date' => '2026-12-20',
                    'startTime' => '09:00',
                    'durationMinutes' => 120,
                    'answerInSpace' => true,
                    'templateDefinitionId' => $template->id,
                ],
                'sections' => [[
                    'title' => 'Section A',
                    'instructions' => 'Answer all questions.',
                    'questions' => [['questionRevisionId' => $question->current_revision_id]],
                ]],
            ]);
        $paperResponse->assertSessionHasNoErrors();

        $assignment->refresh();
        $this->assertNotNull($assignment->examination_id);
        $this->assertSame('in_progress', $assignment->status);
        $paperResponse->assertRedirect(route('lecturer.exam-papers.edit', $assignment->examination_id));

        $this->actingAs($lecturer)
            ->get(route('lecturer.exam-papers.edit', $assignment->examination_id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('assignment.id', $assignment->id)
                ->where('assignment.title', 'Prepare the midterm examination'));

        $this->actingAs($lecturer)
            ->put(route('lecturer.exam-papers.update', $assignment->examination_id), [
                'assignmentId' => $assignment->id,
                'details' => [
                    'courseId' => $otherCourse->id,
                    'examType' => 'FINAL EXAMINATION',
                    'semesterName' => '',
                    'session' => '',
                    'venue' => '',
                    'date' => '2026-12-20',
                    'startTime' => '09:00',
                    'durationMinutes' => 120,
                    'answerInSpace' => true,
                    'templateDefinitionId' => $template->id,
                ],
                'sections' => [[
                    'title' => 'Section A',
                    'instructions' => 'Answer all questions.',
                    'questions' => [['questionRevisionId' => $otherQuestion->current_revision_id]],
                ]],
            ])
            ->assertSessionHasErrors(['details.courseId', 'details.examType']);
    }

    public function test_moderator_paper_decisions_update_the_linked_assignment_status(): void
    {
        $moderator = $this->createUser('decisionmoderator', 'moderator');
        $lecturer = $this->createUser('decisionlecturer', 'lecturer');
        $course = Course::create(['code' => 'DEC101', 'title' => 'Decision Course']);

        foreach ([
            ['decision' => 'approved', 'status' => 'completed'],
            ['decision' => 'revision_requested', 'status' => 'revision_requested'],
        ] as $caseData) {
            $examination = Examination::create([
                'course_id' => $course->id,
                'title' => 'Assigned examination',
                'creator_id' => $lecturer->id,
                'status' => 'pending_review',
            ]);
            $revision = ExaminationRevision::create([
                'examination_id' => $examination->id,
                'revision_number' => 1,
                'created_by' => $lecturer->id,
            ]);
            $assignment = LecturerAssignment::query()->create([
                'title' => 'Prepare the examination',
                'lecturer_id' => $lecturer->id,
                'assigned_by' => $moderator->id,
                'course_id' => $course->id,
                'examination_id' => $examination->id,
                'exam_type' => 'FINAL EXAMINATION',
                'instructions' => 'Prepare the assigned paper.',
                'status' => 'submitted',
            ]);
            $reviewCase = app(ModerationService::class)->createExaminationReviewCase($revision);

            $this->actingAs($moderator)
                ->post(route('moderator.review-cases.decide', $reviewCase->id), [
                    'decision' => $caseData['decision'],
                    'feedback' => 'Please review this paper decision.',
                ])
                ->assertRedirect(route('moderator.paper-reviews.index'));

            $this->assertDatabaseHas('lecturer_assignments', [
                'id' => $assignment->id,
                'status' => $caseData['status'],
            ]);
        }
    }

    public function test_lecturer_dashboard_shows_own_assignments_and_summary(): void
    {
        $lecturer = $this->createUser('dashboardlecturer', 'lecturer');
        $otherLecturer = $this->createUser('otherdashboardlecturer', 'lecturer');
        $course = Course::create(['code' => 'DASH303', 'title' => 'Dashboard Course']);
        $activeAssignment = LecturerAssignment::query()->create([
            'title' => 'Prepare the final paper',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'FINAL EXAMINATION',
            'instructions' => 'Prepare the assigned paper.',
            'due_at' => now()->addDays(3)->toDateString(),
            'status' => 'assigned',
        ]);
        LecturerAssignment::query()->create([
            'title' => 'Other Lecturer task',
            'lecturer_id' => $otherLecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'MIDTERM EXAMINATION',
            'instructions' => 'Private instructions.',
            'status' => 'assigned',
        ]);
        LecturerAssignment::query()->create([
            'title' => 'Submitted paper',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'MIDTERM EXAMINATION',
            'instructions' => 'Awaiting moderation.',
            'status' => 'submitted',
        ]);
        LecturerAssignment::query()->create([
            'title' => 'Approved paper',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'QUIZ',
            'instructions' => 'Approved.',
            'status' => 'completed',
        ]);
        Examination::query()->create([
            'course_id' => $course->id,
            'title' => 'Lecturer paper',
            'creator_id' => $lecturer->id,
            'status' => 'draft',
        ]);

        $this->actingAs($lecturer)
            ->get(route('lecturer.dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Dashboard')
                ->where('summary.activeAssignments', 1)
                ->where('summary.submitted', 1)
                ->where('summary.completed', 1)
                ->where('summary.papers', 1)
                ->where('summary.questions', 0)
                ->has('assignments', 3)
                ->where('assignments.0.id', $activeAssignment->id)
                ->where('assignments.1.status', 'submitted')
                ->where('assignments.2.status', 'completed')
                ->where('workspaceNotifications.count', 1)
                ->has('workspaceNotifications.items', 1)
                ->where('workspaceNotifications.items.0.id', 'assignment-'.$activeAssignment->id)
                ->where('workspaceNotifications.items.0.href', '/lecturer/dashboard#assignments'));
    }

    public function test_dashboard_marks_overdue_active_work_and_keeps_completed_work_visible(): void
    {
        $lecturer = $this->createUser('overduedashboardlecturer', 'lecturer');
        $course = Course::create(['code' => 'LATE303', 'title' => 'Overdue Dashboard Course']);
        $overdueAssignment = LecturerAssignment::query()->create([
            'title' => 'Overdue paper',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'FINAL EXAMINATION',
            'instructions' => 'Complete the paper.',
            'due_at' => today()->subDay()->toDateString(),
            'status' => 'in_progress',
        ]);
        $dueTodayAssignment = LecturerAssignment::query()->create([
            'title' => 'Due today paper',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'QUIZ',
            'instructions' => 'Complete today.',
            'due_at' => today()->toDateString(),
            'status' => 'assigned',
        ]);
        $completedAssignment = LecturerAssignment::query()->create([
            'title' => 'Completed paper',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'MIDTERM EXAMINATION',
            'instructions' => 'Approved paper.',
            'due_at' => today()->subDay()->toDateString(),
            'status' => 'completed',
        ]);

        $this->actingAs($lecturer)
            ->get(route('lecturer.dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Dashboard')
                ->where('summary.activeAssignments', 2)
                ->where('summary.completed', 1)
                ->has('assignments', 3)
                ->where('assignments.0.id', $overdueAssignment->id)
                ->where('assignments.0.isOverdue', true)
                ->where('assignments.1.id', $dueTodayAssignment->id)
                ->where('assignments.1.isOverdue', false)
                ->where('assignments.2.id', $completedAssignment->id)
                ->where('assignments.2.isOverdue', false));
    }

    public function test_lecturer_notifications_include_new_assignments_and_upcoming_deadlines(): void
    {
        $lecturer = $this->createUser('deadlinelecturer', 'lecturer');
        $otherLecturer = $this->createUser('otherdeadlinelecturer', 'lecturer');
        $course = Course::create(['code' => 'DUE404', 'title' => 'Deadline Course']);
        $overdue = LecturerAssignment::query()->create([
            'title' => 'Overdue task',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'FINAL EXAMINATION',
            'instructions' => 'Complete the overdue paper.',
            'due_at' => today()->subDay()->toDateString(),
            'status' => 'in_progress',
        ]);
        $dueInSevenDays = LecturerAssignment::query()->create([
            'title' => 'Upcoming task',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'MIDTERM EXAMINATION',
            'instructions' => 'Complete the upcoming paper.',
            'due_at' => today()->addDays(7)->toDateString(),
            'status' => 'assigned',
        ]);
        $laterAssignment = LecturerAssignment::query()->create([
            'title' => 'Later task',
            'lecturer_id' => $lecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'QUIZ',
            'instructions' => 'Complete the later paper.',
            'due_at' => today()->addDays(8)->toDateString(),
            'status' => 'assigned',
        ]);
        LecturerAssignment::query()->create([
            'title' => 'Other lecturer task',
            'lecturer_id' => $otherLecturer->id,
            'course_id' => $course->id,
            'exam_type' => 'QUIZ',
            'instructions' => 'This belongs to another lecturer.',
            'due_at' => today()->addDay()->toDateString(),
            'status' => 'assigned',
        ]);

        $this->actingAs($lecturer)
            ->get(route('lecturer.dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('workspaceNotifications.count', 3)
                ->has('workspaceNotifications.items', 3)
                ->where('workspaceNotifications.items.0.id', 'assignment-'.$overdue->id)
                ->where('workspaceNotifications.items.0.overdue', true)
                ->where('workspaceNotifications.items.1.id', 'assignment-'.$dueInSevenDays->id)
                ->where('workspaceNotifications.items.2.id', 'assignment-new-'.$laterAssignment->id)
                ->where('workspaceNotifications.items.2.title', 'New assignment'));
    }

    private function createUser(string $name, string $roleName): User
    {
        $role = Role::firstOrCreate(
            ['name' => $roleName],
            ['display_name' => ucfirst($roleName)],
        );
        $user = User::create([
            'name' => $name,
            'email' => $name.'@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $role->id]);

        return $user;
    }
}
