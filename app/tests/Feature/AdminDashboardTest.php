<?php

namespace Tests\Feature;

use App\Models\Clo;
use App\Models\Course;
use App\Models\Examination;
use App\Models\ExaminationRevision;
use App\Models\GeneratedArtifact;
use App\Models\RenderRequest;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\TemplateDefinition;
use App\Models\TemplateVersion;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminDashboardTest extends TestCase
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
        $this->admin = $this->createUser('dashboardadmin', 'dashboard.admin@example.edu', $adminRole->id);
        $this->lecturer = $this->createUser('dashboardlecturer', 'dashboard.lecturer@example.edu', $lecturerRole->id);
        $this->course = Course::create(['code' => 'DASH101', 'title' => 'Dashboard Course']);
        Topic::create(['course_id' => $this->course->id, 'name' => 'Dashboard Topic']);
        Clo::create(['course_id' => $this->course->id, 'code' => 'CLO1', 'description' => 'Dashboard outcome']);
    }

    public function test_admin_dashboard_uses_live_summary_and_template_version_data(): void
    {
        $definition = TemplateDefinition::create([
            'code' => 'UUM-EXAM',
            'name' => 'UUM Final Exam',
            'created_by' => $this->admin->id,
        ]);
        $olderVersion = TemplateVersion::create([
            'template_definition_id' => $definition->id,
            'version_number' => 1,
            'layout_settings_json' => ['template' => 'storage/app/templates/uum_template.tex'],
            'created_by' => $this->admin->id,
            'is_approved' => false,
            'created_at' => '2026-09-21 09:00:00',
        ]);
        $currentVersion = TemplateVersion::create([
            'template_definition_id' => $definition->id,
            'version_number' => 2,
            'layout_settings_json' => [
                'page_size' => 'A4',
                'font' => 'Helvetica, 12 pt',
                'answer_space' => '2.5 cm per mark',
            ],
            'created_by' => $this->admin->id,
            'is_approved' => true,
            'created_at' => '2026-10-05 09:00:00',
        ]);

        app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $this->lecturer->id],
            ['prompt_text' => 'Question available to Admin', 'default_marks' => 3],
        );
        app(\App\Services\QuestionService::class)->createQuestion(
            ['course_id' => $this->course->id, 'author_id' => $this->admin->id],
            ['prompt_text' => 'Admin-authored question not included in paper builder', 'default_marks' => 2],
        );

        $examination = Examination::create([
            'course_id' => $this->course->id,
            'title' => 'Generated final examination',
            'creator_id' => $this->lecturer->id,
            'status' => 'generated',
        ]);
        $revision = ExaminationRevision::create([
            'examination_id' => $examination->id,
            'revision_number' => 1,
            'template_version_id' => $olderVersion->id,
            'created_by' => $this->admin->id,
            'created_at' => '2026-10-12 12:00:00',
        ]);
        $examination->update(['current_revision_id' => $revision->id]);
        $render = RenderRequest::create([
            'examination_revision_id' => $revision->id,
            'template_version_id' => $olderVersion->id,
            'requested_by' => $this->admin->id,
            'request_type' => 'final_pdf',
            'status' => 'completed',
        ]);
        $artifact = GeneratedArtifact::create([
            'render_request_id' => $render->id,
            'file_path' => 'generated-papers/1/revision-1.pdf',
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'created_at' => '2026-10-12 12:30:00',
        ]);

        $adminExamination = Examination::create([
            'course_id' => $this->course->id,
            'title' => 'Administrator-generated examination',
            'creator_id' => $this->admin->id,
            'status' => 'generated',
        ]);
        $adminRevision = ExaminationRevision::create([
            'examination_id' => $adminExamination->id,
            'revision_number' => 1,
            'template_version_id' => $olderVersion->id,
            'created_by' => $this->admin->id,
            'created_at' => '2026-10-12 12:00:00',
        ]);
        $adminExamination->update(['current_revision_id' => $adminRevision->id]);
        $adminRender = RenderRequest::create([
            'examination_revision_id' => $adminRevision->id,
            'template_version_id' => $olderVersion->id,
            'requested_by' => $this->admin->id,
            'request_type' => 'final_pdf',
            'status' => 'completed',
        ]);
        GeneratedArtifact::create([
            'render_request_id' => $adminRender->id,
            'file_path' => 'generated-papers/admin/revision-1.pdf',
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'created_at' => '2026-10-13 12:30:00',
        ]);

        $this->actingAs($this->admin)
            ->get('/admin/dashboard')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Dashboard')
                ->where('summary.templates', 1)
                ->where('summary.courses', 1)
                ->where('summary.topics', 1)
                ->where('summary.clos', 1)
                ->where('summary.questions', 1)
                ->where('summary.lecturers', 1)
                ->where('summary.papersGenerated', 1)
                ->where('summary.lastGeneratedAt', '2026-10-12 12:30:00')
                ->where('analytics.paperStatuses.0.label', 'Generated')
                ->where('analytics.paperStatuses.0.value', 1)
                ->where('template.name', 'UUM Final Exam')
                ->where('template.version', $currentVersion->version_number)
                ->where('template.status', 'Current')
                ->where('template.editor', $this->admin->name)
                ->where('template.settings.0.label', 'Font')
                ->where('template.settings.0.value', 'Helvetica, 12 pt')
                ->where('template.settings.1.value', "Top 2.5 cm, Right 2.1 cm\nBottom 2.5 cm, Left 2.1 cm")
                ->where('template.settings.3.label', 'Answer space per mark')
                ->where(
                    'template.previewUrl',
                    route('admin.templates.versions.preview', [
                        'template' => $definition->id,
                        'version' => $currentVersion->id,
                    ]),
                )
                ->where('template.versions.0.isCurrent', true)
                ->where(
                    'template.versions.1.previewUrl',
                    route('admin.templates.versions.preview', [
                        'template' => $definition->id,
                        'version' => $olderVersion->id,
                    ]),
                ));
    }

    public function test_admin_dashboard_shows_an_empty_template_state_without_creating_template_data(): void
    {
        $this->actingAs($this->admin)
            ->get('/admin/dashboard')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Dashboard')
                ->where('summary.templates', 0)
                ->where('template', null));

        $this->assertDatabaseCount('template_definitions', 0);
        $this->assertDatabaseCount('template_versions', 0);
    }

    public function test_admin_notifications_only_include_moderator_accounts_waiting_for_approval(): void
    {
        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);
        $pendingModerator = User::create([
            'name' => 'Pending Moderator',
            'email' => 'pending.moderator@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'pending_activation',
        ]);
        RoleAssignment::create(['user_id' => $pendingModerator->id, 'role_id' => $moderatorRole->id]);

        $this->createUser('active moderator', 'active.moderator@example.edu', $moderatorRole->id);

        $this->actingAs($this->admin)
            ->get(route('admin.dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('workspaceNotifications.count', 1)
                ->has('workspaceNotifications.items', 1)
                ->where('workspaceNotifications.items.0.id', 'moderator-'.$pendingModerator->id)
                ->where('workspaceNotifications.items.0.isRead', false)
                ->where('workspaceNotifications.items.0.href', '/admin/dashboard'));
    }

    public function test_admin_sees_only_the_seven_latest_notifications_and_can_mark_all_read(): void
    {
        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);
        $moderators = [];

        for ($index = 1; $index <= 8; $index++) {
            $moderator = User::create([
                'name' => 'Pending Moderator '.$index,
                'email' => 'pending.moderator.'.$index.'@example.edu',
                'password' => Hash::make('CorrectPassword123!'),
                'status' => 'pending_activation',
            ]);
            DB::table('users')
                ->where('id', $moderator->id)
                ->update(['created_at' => now()->subDays(8 - $index)->toDateTimeString()]);
            RoleAssignment::create(['user_id' => $moderator->id, 'role_id' => $moderatorRole->id]);
            $moderators[] = $moderator;
        }

        $this->actingAs($this->admin)
            ->get(route('admin.dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('workspaceNotifications.count', 8)
                ->has('workspaceNotifications.items', 7)
                ->where('workspaceNotifications.items.0.id', 'moderator-'.$moderators[7]->id)
                ->where('workspaceNotifications.items.6.id', 'moderator-'.$moderators[1]->id));

        $this->post(route('workspace-notifications.read-all'))
            ->assertRedirect();

        $this->get(route('admin.dashboard'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('workspaceNotifications.count', 0)
                ->has('workspaceNotifications.items', 7)
                ->where('workspaceNotifications.items.0.isRead', true));

        $this->assertDatabaseCount('workspace_notification_reads', 8);
    }

    public function test_admin_can_mark_workspace_notifications_as_read(): void
    {
        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);
        $pendingModerator = User::create([
            'name' => 'Read State Moderator',
            'email' => 'read.state.moderator@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'pending_activation',
        ]);
        RoleAssignment::create(['user_id' => $pendingModerator->id, 'role_id' => $moderatorRole->id]);
        $notificationId = 'moderator-'.$pendingModerator->id;

        $this->actingAs($this->admin)
            ->post(route('workspace-notifications.read', $notificationId))
            ->assertRedirect();

        $this->assertDatabaseHas('workspace_notification_reads', [
            'user_id' => $this->admin->id,
            'notification_key' => $notificationId,
        ]);

        $this->get(route('admin.dashboard'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('workspaceNotifications.count', 0)
                ->where('workspaceNotifications.items.0.isRead', true));

        $this->post(route('workspace-notifications.read', 'question-review-999'))
            ->assertNotFound();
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
