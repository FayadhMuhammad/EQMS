<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Examination;
use App\Models\ExaminationRevision;
use App\Models\GeneratedArtifact;
use App\Models\RenderRequest;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Services\ExaminationService;
use App\Services\TemplateLayoutSettings;
use App\Services\TemplateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminGeneratedPaperListTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $lecturer;

    private TemplateVersion $templateVersion;

    protected function setUp(): void
    {
        parent::setUp();

        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Administrator']);
        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $this->admin = $this->createUser('Generated Paper Admin', 'generated.admin@example.edu', $adminRole);
        $this->lecturer = $this->createUser('Generated Paper Lecturer', 'generated.lecturer@example.edu', $lecturerRole);
        Storage::fake('local');

        $template = app(TemplateService::class)->createTemplateDefinition(
            ['code' => 'GENERATED-PAPER', 'name' => 'Generated Paper Template', 'created_by' => $this->admin->id],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $this->admin->id,
                'is_approved' => true,
            ],
        );
        $this->templateVersion = $template->versions()->firstOrFail();
    }

    public function test_admin_list_only_shows_lecturer_papers_with_a_successfully_generated_system_template_pdf(): void
    {
        $included = $this->createPaper($this->lecturer, 'Included generated paper', $this->templateVersion);
        $artifact = $this->attachGeneratedPdf($included->currentRevision, $this->templateVersion);

        $linkedLegacyPaper = $this->createPaper($this->lecturer, 'Paper linked through its generated PDF');
        $this->attachGeneratedPdf($linkedLegacyPaper->currentRevision, $this->templateVersion);

        $this->createPaper($this->lecturer, 'Legacy paper without system template');

        $this->createPaper($this->lecturer, 'Lecturer draft');

        $administratorPaper = $this->createPaper($this->admin, 'Administrator paper', $this->templateVersion);
        $this->attachGeneratedPdf($administratorPaper->currentRevision, $this->templateVersion);

        $this->actingAs($this->admin)
            ->get(route('admin.papers.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Papers/Index')
                ->where('papers.total', 2)
                ->where('papers.data.0.id', $linkedLegacyPaper->id)
                ->where('papers.data.1.id', $included->id)
                ->where('papers.data.1.title', 'Included generated paper')
                ->where('papers.data.1.templateName', 'Generated Paper Template')
                ->where('papers.data.1.templateVersion', 1)
                ->where('papers.data.1.status', 'generated')
                ->where('papers.data.1.pdfPreviewUrl', route('admin.papers.artifacts.download', [
                    'artifact' => $artifact->id,
                    'inline' => 1,
                ]))
                ->where('papers.data.1.pdfDownloadUrl', route('admin.papers.artifacts.download', [
                    'artifact' => $artifact->id,
                ])));

        $this->get(route('admin.papers.artifacts.download', ['artifact' => $artifact->id, 'inline' => 1]))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('Content-Disposition', 'inline; filename="examination-paper-'.$artifact->id.'.pdf"');
        $this->get(route('admin.papers.artifacts.download', ['artifact' => $artifact->id]))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('Content-Disposition', 'attachment; filename="examination-paper-'.$artifact->id.'.pdf"');
    }

    public function test_generated_paper_remains_listed_when_it_has_a_newer_unsent_revision(): void
    {
        $paper = $this->createPaper($this->lecturer, 'Paper with saved generated PDF', $this->templateVersion);
        $this->attachGeneratedPdf($paper->currentRevision, $this->templateVersion);

        $newRevision = app(ExaminationService::class)->createRevision($paper, [
            'template_version_id' => $this->templateVersion->id,
            'paper_meta' => ['template_version_id' => $this->templateVersion->id],
            'created_by' => $this->lecturer->id,
            'change_summary' => 'Saved a newer draft',
        ]);

        $this->actingAs($this->admin)
            ->get(route('admin.papers.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('papers.total', 1)
                ->where('papers.data.0.id', $paper->id)
                ->where('papers.data.0.templateVersion', 1));

        $this->assertSame($newRevision->id, $paper->fresh()->current_revision_id);
    }

    public function test_papers_are_ordered_by_the_latest_generated_pdf(): void
    {
        $olderPaper = $this->createPaper($this->lecturer, 'Older generated paper', $this->templateVersion);
        $olderArtifact = $this->attachGeneratedPdf($olderPaper->currentRevision, $this->templateVersion);
        $newerPaper = $this->createPaper($this->lecturer, 'Newer generated paper', $this->templateVersion);
        $newerArtifact = $this->attachGeneratedPdf($newerPaper->currentRevision, $this->templateVersion);

        DB::table('generated_artifacts')->where('id', $olderArtifact->id)->update(['created_at' => '2025-01-01 00:00:00']);
        DB::table('generated_artifacts')->where('id', $newerArtifact->id)->update(['created_at' => '2025-01-02 00:00:00']);
        DB::table('examinations')->where('id', $olderPaper->id)->update(['updated_at' => '2030-01-01 00:00:00']);

        $this->actingAs($this->admin)
            ->get(route('admin.papers.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('papers.data.0.id', $newerPaper->id)
                ->where('papers.data.1.id', $olderPaper->id));
    }

    public function test_admin_generated_paper_list_shows_ten_papers_per_page(): void
    {
        for ($index = 1; $index <= 11; $index++) {
            $paper = $this->createPaper($this->lecturer, "Paginated generated paper {$index}", $this->templateVersion);
            $this->attachGeneratedPdf($paper->currentRevision, $this->templateVersion);
        }

        $this->actingAs($this->admin)
            ->get(route('admin.papers.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('papers.total', 11)
                ->where('papers.current_page', 1)
                ->where('papers.last_page', 2)
                ->has('papers.data', 10)
                ->where('papers.data.0.title', 'Paginated generated paper 11')
                ->where('papers.next_page_url', route('admin.papers.index', ['page' => 2])));

        $this->get(route('admin.papers.index', ['page' => 2]))
            ->assertInertia(fn (Assert $page) => $page
                ->where('papers.current_page', 2)
                ->has('papers.data', 1)
                ->where('papers.prev_page_url', route('admin.papers.index', ['page' => 1]))
                ->where('papers.next_page_url', null));
    }

    private function createUser(string $name, string $email, Role $role): User
    {
        $user = User::create([
            'name' => $name,
            'email' => $email,
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $role->id]);

        return $user;
    }

    private function createPaper(User $creator, string $title, ?TemplateVersion $version = null): Examination
    {
        $course = Course::create([
            'code' => 'GEN'.Course::query()->count().'01',
            'title' => 'Generated paper test course',
        ]);

        return app(ExaminationService::class)->createExamination(
            [
                'course_id' => $course->id,
                'title' => $title,
                'creator_id' => $creator->id,
            ],
            [
                'template_version_id' => $version?->id,
                'paper_meta' => $version === null ? null : ['template_version_id' => $version->id],
                'created_by' => $creator->id,
            ],
        );
    }

    private function attachGeneratedPdf(ExaminationRevision $revision, ?TemplateVersion $version): GeneratedArtifact
    {
        $renderRequest = RenderRequest::create([
            'examination_revision_id' => $revision->id,
            'template_version_id' => $version?->id,
            'requested_by' => $revision->created_by,
            'request_type' => 'final_pdf',
            'status' => 'completed',
        ]);

        $filePath = 'generated-papers/'.$renderRequest->id.'.pdf';
        Storage::disk('local')->put($filePath, '%PDF-1.4 generated paper fixture');

        return GeneratedArtifact::create([
            'render_request_id' => $renderRequest->id,
            'file_path' => $filePath,
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'created_at' => now(),
        ]);
    }
}
