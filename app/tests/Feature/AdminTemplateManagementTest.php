<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\GeneratedArtifact;
use App\Models\RenderRequest;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\TemplateDefinition;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Services\ExaminationService;
use App\Services\TemplateLayoutSettings;
use App\Services\TemplateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminTemplateManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $role = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $this->admin = User::create([
            'name' => 'Template Manager',
            'email' => 'template.manager@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $this->admin->id, 'role_id' => $role->id]);
    }

    public function test_template_list_includes_all_versions_and_identifies_the_current_one(): void
    {
        $template = $this->createTemplate('VERSION-LIST');
        $secondVersion = app(TemplateService::class)->createTemplateVersion(
            $template,
            app(TemplateLayoutSettings::class)->defaults(),
            $this->admin->id,
            true,
        );

        $this->actingAs($this->admin)
            ->get(route('admin.templates.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Templates/Index')
                ->where('templates.0.id', $template->id)
                ->has('templates.0.versions', 2)
                ->where('templates.0.versions.0.id', $secondVersion->id)
                ->where('templates.0.versions.0.isCurrent', true)
                ->where('templates.0.versions.1.number', 1)
                ->where('templates.0.versions.1.isCurrent', false));
    }

    public function test_template_list_shows_five_versions_per_page(): void
    {
        $template = $this->createTemplate('PAGINATION');
        for ($index = 2; $index <= 6; $index++) {
            app(TemplateService::class)->createTemplateVersion(
                $template,
                app(TemplateLayoutSettings::class)->defaults(),
                $this->admin->id,
            );
        }

        $this->actingAs($this->admin)
            ->get(route('admin.templates.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('templatePagination.total', 6)
                ->where('templatePagination.currentPage', 1)
                ->where('templatePagination.lastPage', 2)
                ->where('templatePagination.from', 1)
                ->where('templatePagination.to', 5)
                ->has('templates.0.versions', 5)
                ->where('templates.0.code', 'PAGINATION')
                ->where('templatePagination.nextUrl', route('admin.templates.index', ['page' => 2])));

        $this->get(route('admin.templates.index', ['page' => 2]))
            ->assertInertia(fn (Assert $page) => $page
                ->where('templatePagination.currentPage', 2)
                ->where('templatePagination.from', 6)
                ->where('templatePagination.to', 6)
                ->has('templates.0.versions', 1)
                ->where('templates.0.versions.0.number', 2)
                ->where('templatePagination.previousUrl', route('admin.templates.index', ['page' => 1]))
                ->where('templatePagination.nextUrl', null));
    }

    public function test_each_version_can_be_edited_without_overwriting_its_saved_layout(): void
    {
        $template = $this->createTemplate('VERSION-EDIT');
        $sourceVersion = $template->versions()->firstOrFail();
        $sourceSettings = $sourceVersion->layout_settings_json;
        $newerSettings = $sourceSettings;
        $newerSettings['page']['fontSize'] = 10;
        $newerVersion = app(TemplateService::class)->createTemplateVersion(
            $template,
            $newerSettings,
            $this->admin->id,
        );
        $editedSettings = $sourceSettings;
        $editedSettings['page']['fontSize'] = 11;

        $this->actingAs($this->admin)
            ->get(route('admin.templates.versions.edit', [$template, $sourceVersion]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('template.versionId', $sourceVersion->id)
                ->where('template.version', $sourceVersion->version_number)
                ->where('template.layoutSettings.page.fontSize', $sourceSettings['page']['fontSize']));

        $response = $this->actingAs($this->admin)
            ->put(route('admin.templates.versions.update', [$template, $sourceVersion]), [
                'code' => $template->code,
                'name' => $template->name,
                'description' => $template->description,
                'layout_settings_json' => $editedSettings,
            ]);
        $response->assertRedirect()->assertSessionHasNoErrors();

        $savedDraft = $template->versions()->orderByDesc('version_number')->firstOrFail();
        $this->assertSame(3, $savedDraft->version_number);
        $this->assertTrue($savedDraft->is_draft);
        $this->assertEquals(11, $savedDraft->layout_settings_json['page']['fontSize']);
        $this->assertSame($sourceSettings, $sourceVersion->fresh()->layout_settings_json);
        $this->assertSame($newerSettings, $newerVersion->fresh()->layout_settings_json);
        $this->assertSame($sourceVersion->id, app(TemplateService::class)->getActiveVersion($template)->id);
    }

    public function test_saving_a_draft_already_referenced_by_a_paper_creates_a_new_draft(): void
    {
        $template = $this->createTemplate('REFERENCED-DRAFT');
        $service = app(TemplateService::class);
        $settings = app(TemplateLayoutSettings::class)->defaults();
        $originalFontSize = $settings['page']['fontSize'];
        $firstDraft = $service->saveDraftVersion($template, $settings, $this->admin->id);
        $course = Course::create(['code' => 'DRAF101', 'title' => 'Draft Test Course']);
        app(ExaminationService::class)->createExamination(
            [
                'course_id' => $course->id,
                'title' => 'Referenced draft test',
                'creator_id' => $this->admin->id,
            ],
            [
                'template_version_id' => $firstDraft->id,
                'created_by' => $this->admin->id,
            ],
        );

        $settings['page']['fontSize'] = 13;
        $secondDraft = $service->saveDraftVersion($template, $settings, $this->admin->id);

        $this->assertNotSame($firstDraft->id, $secondDraft->id);
        $this->assertFalse($firstDraft->fresh()->is_draft);
        $this->assertSame($originalFontSize, $firstDraft->fresh()->layout_settings_json['page']['fontSize']);
        $this->assertTrue($secondDraft->is_draft);
        $this->assertSame(13, $secondDraft->layout_settings_json['page']['fontSize']);
        $this->assertTrue($template->versions()->where('is_approved', true)->exists());
    }

    public function test_current_template_version_stays_above_newer_non_current_versions(): void
    {
        $template = $this->createTemplate('CURRENT-STAYS-FIRST');
        $currentVersion = $template->versions()->firstOrFail();
        $newVersion = app(TemplateService::class)->createTemplateVersion(
            $template,
            app(TemplateLayoutSettings::class)->defaults(),
            $this->admin->id,
        );

        $this->actingAs($this->admin)
            ->get(route('admin.templates.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('templates.0.versions.0.id', $currentVersion->id)
                ->where('templates.0.versions.0.isCurrent', true)
                ->where('templates.0.versions.1.id', $newVersion->id)
                ->where('templates.0.versions.1.isCurrent', false));
    }

    public function test_active_template_version_is_first_and_latest_other_version_follows_it(): void
    {
        $this->createTemplate('Z-ACTIVE');
        $newestTemplate = $this->createTemplate('A-NEWEST', false);
        $newestVersion = app(TemplateService::class)->createTemplateVersion(
            $newestTemplate,
            app(TemplateLayoutSettings::class)->defaults(),
            $this->admin->id,
        );
        $newestVersion->forceFill(['created_at' => '2030-01-02 00:00:00'])->save();

        $this->actingAs($this->admin)
            ->get(route('admin.templates.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('templates.0.code', 'Z-ACTIVE')
                ->where('templates.0.versions.0.isCurrent', true)
                ->where('templates.1.code', 'A-NEWEST')
                ->where('templates.1.versions.0.id', $newestVersion->id));
    }

    public function test_template_list_marks_only_unused_non_current_templates_as_deletable(): void
    {
        $currentTemplate = $this->createTemplate('CURRENT-FLAG');
        $unusedTemplate = $this->createTemplate('UNUSED-FLAG', false);

        $this->actingAs($this->admin)
            ->get(route('admin.templates.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('templates.0.id', $currentTemplate->id)
                ->where('templates.0.versions.0.isDeletable', false)
                ->where('templates.1.id', $unusedTemplate->id)
                ->where('templates.1.versions.0.isDeletable', true)
                ->where('templates.1.versions.0.isDraft', true));
    }

    public function test_admin_can_choose_a_template_version_as_the_global_current_template(): void
    {
        $template = $this->createTemplate('VERSION-ACTIVATE');
        $firstVersion = $template->versions()->firstOrFail();
        $secondVersion = app(TemplateService::class)->saveDraftVersion(
            $template,
            app(TemplateLayoutSettings::class)->defaults(),
            $this->admin->id,
        );
        $otherTemplate = $this->createTemplate('OTHER-CURRENT');
        $otherVersion = $otherTemplate->versions()->firstOrFail();

        $this->actingAs($this->admin)
            ->put(route('admin.templates.versions.activate', [$template, $secondVersion]))
            ->assertRedirect(route('admin.templates.index'))
            ->assertSessionHas('success');

        $this->assertFalse($firstVersion->fresh()->is_approved);
        $this->assertTrue($secondVersion->fresh()->is_approved);
        $this->assertFalse($otherVersion->fresh()->is_approved);
        $this->assertFalse($secondVersion->fresh()->is_draft);
        $this->assertSame($secondVersion->id, app(TemplateService::class)->getActiveVersion($template)->id);
    }

    public function test_new_template_starts_from_active_default_when_available(): void
    {
        $activeTemplate = $this->createTemplate('ACTIVE-DEFAULT');

        $this->actingAs($this->admin)
            ->get(route('admin.templates.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('initialStartFrom', 'default')
                ->where('activeDefaultSettings.schema', 3)
                ->where('activeDefaultSettings.cover.elements.0.id', 'cover-top-banner'));
    }

    public function test_new_template_starts_from_starter_when_no_active_default_exists(): void
    {
        $this->actingAs($this->admin)
            ->get(route('admin.templates.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('initialStartFrom', 'starter')
                ->where('activeDefaultSettings', null));
    }

    public function test_most_used_completed_pdf_template_version_is_preferred_over_the_active_version(): void
    {
        $template = $this->createTemplate('MOST-USED');
        $mostUsedVersion = $template->versions()->firstOrFail();
        $activeVersion = app(TemplateService::class)->createTemplateVersion(
            $template,
            app(TemplateLayoutSettings::class)->defaults(),
            $this->admin->id,
            true,
        );
        $course = Course::create(['code' => 'CSCI100', 'title' => 'Computing']);
        $exam = app(ExaminationService::class)->createExamination(
            [
                'course_id' => $course->id,
                'title' => 'Template usage test',
                'creator_id' => $this->admin->id,
            ],
            [
                'duration_minutes' => 60,
                'template_version_id' => $mostUsedVersion->id,
                'created_by' => $this->admin->id,
            ],
        );

        foreach (array_merge(
            array_fill(0, 3, $mostUsedVersion),
            [$activeVersion],
        ) as $index => $version) {
            $renderRequest = RenderRequest::create([
                'examination_revision_id' => $exam->current_revision_id,
                'template_version_id' => $version->id,
                'requested_by' => $this->admin->id,
                'request_type' => 'final_pdf',
                'status' => 'completed',
            ]);
            GeneratedArtifact::create([
                'render_request_id' => $renderRequest->id,
                'file_path' => "papers/template-test-{$index}.pdf",
                'disk' => 'local',
                'mime_type' => 'application/pdf',
                'file_size_bytes' => 1,
                'sha256_checksum' => hash('sha256', (string) $index),
                'confidentiality_classification' => 'confidential',
            ]);
        }

        $this->assertSame(
            $mostUsedVersion->id,
            app(TemplateService::class)->getMostUsedVersion($template)->id,
        );
    }

    public function test_admin_can_delete_an_unused_non_current_template_including_the_default_code(): void
    {
        $template = $this->createTemplate('UNUSED-DELETE');
        $this->createTemplate('REPLACEMENT-CURRENT');

        $this->actingAs($this->admin)
            ->get(route('admin.templates.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('templates.1.id', $template->id)
                ->where('templates.1.versions.0.isDeletable', true));

        $this->actingAs($this->admin)
            ->delete(route('admin.templates.destroy', $template))
            ->assertRedirect(route('admin.templates.index'))
            ->assertSessionHas('success', 'Template deleted.');

        $this->assertDatabaseMissing('template_definitions', ['id' => $template->id]);
        $this->assertDatabaseMissing('template_versions', ['template_definition_id' => $template->id]);

        $defaultTemplate = $this->createTemplate('UUM-EXAM', false);
        $this->delete(route('admin.templates.destroy', $defaultTemplate))
            ->assertRedirect(route('admin.templates.index'))
            ->assertSessionHas('success', 'Template deleted.');
        $this->assertDatabaseMissing('template_definitions', ['id' => $defaultTemplate->id]);
    }

    public function test_current_template_cannot_be_deleted_until_another_template_is_current(): void
    {
        $template = $this->createTemplate('CURRENT-DELETE');

        $this->actingAs($this->admin)
            ->delete(route('admin.templates.destroy', $template))
            ->assertRedirect(route('admin.templates.index'))
            ->assertSessionHas('error', 'Set another template as current before deleting this one.');

        $this->assertDatabaseHas('template_definitions', ['id' => $template->id]);
        $this->assertTrue($template->versions()->firstOrFail()->fresh()->is_approved);
    }

    public function test_admin_can_delete_an_unused_non_current_version_and_keep_current_version(): void
    {
        $template = $this->createTemplate('VERSION-DELETE');
        $currentVersion = app(TemplateService::class)->createTemplateVersion(
            $template,
            app(TemplateLayoutSettings::class)->defaults(),
            $this->admin->id,
            true,
        );
        $oldVersion = $template->versions()->where('version_number', 1)->firstOrFail();

        $this->actingAs($this->admin)
            ->get(route('admin.templates.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('templates.0.versions.0.number', 2)
                ->where('templates.0.versions.0.isDeletable', false)
                ->where('templates.0.versions.1.number', 1)
                ->where('templates.0.versions.1.isDeletable', true));

        $this->delete(route('admin.templates.versions.destroy', [$template, $oldVersion]))
            ->assertRedirect(route('admin.templates.index'))
            ->assertSessionHas('success', 'Template version deleted.');

        $this->assertDatabaseMissing('template_versions', ['id' => $oldVersion->id]);
        $this->assertTrue($currentVersion->fresh()->is_approved);
        $this->assertDatabaseHas('template_definitions', ['id' => $template->id]);
    }

    public function test_current_template_version_cannot_be_deleted(): void
    {
        $template = $this->createTemplate('CURRENT-VERSION-DELETE');
        $currentVersion = $template->versions()->firstOrFail();

        $this->actingAs($this->admin)
            ->delete(route('admin.templates.versions.destroy', [$template, $currentVersion]))
            ->assertRedirect(route('admin.templates.index'))
            ->assertSessionHas('error', 'The current template version cannot be deleted.');

        $this->assertDatabaseHas('template_versions', ['id' => $currentVersion->id]);
    }

    public function test_template_used_by_an_existing_paper_cannot_be_deleted(): void
    {
        $template = $this->createTemplate('USED-TEMPLATE');
        $version = $template->versions()->firstOrFail();
        $this->createTemplate('USED-TEMPLATE-REPLACEMENT');
        $course = Course::create(['code' => 'TMP101', 'title' => 'Template Test Course']);
        app(ExaminationService::class)->createExamination(
            [
                'course_id' => $course->id,
                'title' => 'Template retention test',
                'creator_id' => $this->admin->id,
            ],
            [
                'template_version_id' => $version->id,
                'created_by' => $this->admin->id,
            ],
        );

        $this->actingAs($this->admin)
            ->get(route('admin.templates.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('templates.1.id', $template->id)
                ->where('templates.1.versions.0.isDeletable', false));

        $this->actingAs($this->admin)
            ->delete(route('admin.templates.versions.destroy', [$template, $version]))
            ->assertRedirect(route('admin.templates.index'))
            ->assertSessionHas('error');

        $this->actingAs($this->admin)
            ->delete(route('admin.templates.destroy', $template))
            ->assertRedirect(route('admin.templates.index'))
            ->assertSessionHas('error');

        $this->assertDatabaseHas('template_definitions', ['id' => $template->id]);
        $this->assertDatabaseHas('template_versions', ['id' => $version->id]);
    }

    private function createTemplate(string $code, bool $makeCurrent = true): TemplateDefinition
    {
        return app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => $code,
                'name' => 'Template '.$code,
                'created_by' => $this->admin->id,
            ],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $this->admin->id,
                'is_approved' => $makeCurrent,
            ],
        );
    }
}
