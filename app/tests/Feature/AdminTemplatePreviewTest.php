<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\User;
use App\Services\LatexCompilerService;
use App\Services\TemplateLayoutSettings;
use App\Services\TemplateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Mockery;
use Illuminate\Support\Str;
use Tests\TestCase;

class AdminTemplatePreviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_template_update_accepts_multipart_settings_without_changing_the_current_version(): void
    {
        $role = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Administrator']);
        $admin = User::create([
            'name' => 'Template Admin',
            'email' => 'template.approval@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $admin->id, 'role_id' => $role->id]);

        $settings = app(TemplateLayoutSettings::class)->defaults();
        $originalSettings = $settings;
        $template = app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => 'APPROVAL-TEST',
                'name' => 'Approval Test',
                'created_by' => $admin->id,
            ],
            [
                'layout_settings_json' => $settings,
                'created_by' => $admin->id,
                'is_approved' => false,
            ],
        );
        $settings['questions']['keepTogether'] = false;
        $multipartSettings = $settings;
        array_walk_recursive($multipartSettings, static function (&$value): void {
            if (is_bool($value)) {
                $value = $value ? 'true' : 'false';
            }
        });

        $response = $this->actingAs($admin)
            ->put(route('admin.templates.update', $template), [
                'code' => $template->code,
                'name' => $template->name,
                'layout_settings_json' => $multipartSettings,
                'is_approved' => 'true',
            ])
            ->assertRedirect(route('admin.templates.edit', $template));

        $currentVersionId = $template->versions()->where('is_approved', true)->value('id');
        $this->assertSame($template->versions()->orderBy('version_number')->value('id'), $currentVersionId);
        $draft = $template->versions()->latest('version_number')->firstOrFail();
        $this->assertFalse($draft->is_approved);
        $this->assertTrue($draft->is_draft);
        $savedSettings = $draft->layout_settings_json;
        $this->assertFalse($savedSettings['questions']['keepTogether']);

        $settings['questions']['keepTogether'] = true;
        $this->put(route('admin.templates.update', $template), [
            'code' => $template->code,
            'name' => $template->name,
            'layout_settings_json' => $settings,
            'is_approved' => 'false',
        ])->assertRedirect(route('admin.templates.edit', $template));

        $this->assertSame(2, $template->versions()->count());
        $this->assertSame($draft->id, $template->versions()->latest('version_number')->value('id'));
        $this->assertTrue($draft->fresh()->is_draft);
        $this->assertTrue($draft->fresh()->layout_settings_json['questions']['keepTogether']);
        $this->assertSame($currentVersionId, $template->versions()->where('is_approved', true)->value('id'));
        $this->assertSame(
            $originalSettings,
            $template->versions()->whereKey($currentVersionId)->firstOrFail()->layout_settings_json,
        );
    }

    public function test_template_draft_can_be_saved_and_explicitly_activated(): void
    {
        $role = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Administrator']);
        $admin = User::create([
            'name' => 'Template Admin',
            'email' => 'template.activate@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $admin->id, 'role_id' => $role->id]);

        $settings = app(TemplateLayoutSettings::class)->normalize(
            app(TemplateLayoutSettings::class)->defaults(),
        );
        $template = app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => 'ACTIVATE-DRAFT',
                'name' => 'Activate Draft',
                'created_by' => $admin->id,
            ],
            [
                'layout_settings_json' => $settings,
                'created_by' => $admin->id,
                'is_approved' => false,
            ],
        );
        $settings['page']['fontSize'] = 10;

        $response = $this->actingAs($admin)
            ->put(route('admin.templates.update', $template), [
                'code' => $template->code,
                'name' => $template->name,
                'layout_settings_json' => $settings,
                'activate' => true,
            ])
            ->assertRedirect(route('admin.templates.edit', $template))
            ->assertSessionHas('success', 'The draft was saved and activated for new papers.');

        $this->assertSame(2, $template->versions()->count());
        $activeVersion = $template->versions()->where('is_approved', true)->firstOrFail();
        $this->assertFalse($activeVersion->is_draft);
        $this->assertSame(2, $activeVersion->version_number);
        $this->assertSame(10, $activeVersion->layout_settings_json['page']['fontSize']);
        $this->assertSame(1, \App\Models\TemplateVersion::query()->where('is_approved', true)->count());
    }

    public function test_editor_preview_shows_a_blank_template_with_an_uploaded_logo_without_saving_it(): void
    {
        $role = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Administrator']);
        $admin = User::create([
            'name' => 'Template Admin',
            'email' => 'template.admin@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $admin->id, 'role_id' => $role->id]);

        $settings = app(TemplateLayoutSettings::class)->normalize(
            app(TemplateLayoutSettings::class)->defaults(),
        );
        $template = app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => 'PREVIEW-TEST',
                'name' => 'Preview Test',
                'created_by' => $admin->id,
            ],
            [
                'layout_settings_json' => $settings,
                'created_by' => $admin->id,
                'is_approved' => true,
            ],
        );
        $version = $template->versions->first();

        $compiler = Mockery::mock(LatexCompilerService::class);
        $compiler->shouldReceive('compile')->once()->andReturnUsing(
            function (\Closure $tex, array $assets): string {
                $source = $tex(null);

                $this->assertArrayHasKey('img1.png', $assets);
                $this->assertFileExists($assets['img1.png']);
                $this->assertStringContainsString('\\put(70.0,265.5)', $source);
                $this->assertStringContainsString('\\put(21.0,23.0)', $source);
                $this->assertStringContainsString('ABC 123', $source);
                $this->assertStringContainsString('SAMPLE COURSE', $source);
                $this->assertStringContainsString('FINAL EXAMINATION', $source);
                $this->assertStringContainsString('1 JANUARY 2026', $source);
                $this->assertStringNotContainsString('PREVIEW ONLY', $source);
                $this->assertStringContainsString('SECTION A', $source);

                return "%PDF-1.7\nTemplate preview";
            },
        );
        $this->app->instance(LatexCompilerService::class, $compiler);

        $response = $this->actingAs($admin)
            ->post(route('admin.templates.preview'), [
                'template_id' => $template->id,
                'layout_settings_json' => json_encode($settings, JSON_THROW_ON_ERROR),
                'logo' => new UploadedFile(
                    storage_path('app/templates/uum_logo.png'),
                    'preview-logo.png',
                    'image/png',
                    null,
                    true,
                ),
            ]);
        $response->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('Content-Disposition', 'inline; filename="template-preview.pdf"');

        $this->assertEquals($settings, $version->fresh()->layout_settings_json);
    }

    public function test_version_preview_matches_blank_editor_preview_for_the_same_saved_layout(): void
    {
        Storage::fake('local');
        $role = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Administrator']);
        $admin = User::create([
            'name' => 'Template Admin',
            'email' => 'template.preview@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $admin->id, 'role_id' => $role->id]);

        $templateService = app(TemplateService::class);
        $settings = app(TemplateLayoutSettings::class)->normalize(
            app(TemplateLayoutSettings::class)->defaults(),
        );
        $template = $templateService->createTemplateDefinition(
            [
                'code' => 'VERSION-PREVIEW',
                'name' => 'Version Preview',
                'created_by' => $admin->id,
            ],
            [
                'layout_settings_json' => $settings,
                'created_by' => $admin->id,
                'is_approved' => true,
            ],
        );
        $settings['page']['margins']['left'] = 4;
        $settings['template'] = 'storage/app/templates/old-lecturer-paper.tex';
        $logoPath = 'template-logos/'.Str::uuid().'.jpg';
        Storage::disk('local')->put($logoPath, 'uploaded logo');
        $settings['logo_path'] = $logoPath;
        foreach ($settings['cover']['elements'] as &$element) {
            if (($element['type'] ?? null) === 'image') {
                $element['assetId'] = pathinfo($logoPath, PATHINFO_FILENAME);
            }
        }
        unset($element);
        $version = $templateService->createTemplateVersion($template, $settings, $admin->id);

        $compiler = Mockery::mock(LatexCompilerService::class);
        $sources = [];
        $compiler->shouldReceive('compile')->twice()->andReturnUsing(
            function (\Closure $tex, array $assets) use (&$sources): string {
                $source = $tex(null);
                $sources[] = $source;
                $this->assertArrayHasKey('img1.jpg', $assets);
                $this->assertFileExists($assets['img1.jpg']);
                $this->assertStringContainsString(
                    '\\includegraphics[width=33.0mm,height=13.5mm,keepaspectratio]{img1.jpg}',
                    $source,
                );
                $this->assertStringContainsString('left=4cm', $source);
                $this->assertStringContainsString('\\pagenumbering{arabic}', $source);
                $this->assertStringContainsString('\\EndOfQuestions', $source);
                $this->assertStringNotContainsString('old-lecturer-paper.tex', $source);
                $this->assertStringNotContainsString('STIWK2124', $source);
                $this->assertStringNotContainsString('PREVIEW ONLY', $source);
                $this->assertStringContainsString('SECTION A', $source);

                return "%PDF-1.7\nTemplate preview";
            },
        );
        $this->app->instance(LatexCompilerService::class, $compiler);

        $this->actingAs($admin)
            ->post(route('admin.templates.preview'), [
                'template_id' => $template->id,
                'layout_settings_json' => json_encode($settings, JSON_THROW_ON_ERROR),
            ])
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');

        $this->actingAs($admin)
            ->get(route('admin.templates.versions.preview', [
                'template' => $template->id,
                'version' => $version->id,
            ]))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('Content-Disposition', 'inline; filename="template-'.$template->id.'-version-'.$version->version_number.'-preview.pdf"');

        $this->assertSame($sources[0], $sources[1]);

        $otherTemplate = $templateService->createTemplateDefinition(
            [
                'code' => 'OTHER-PREVIEW',
                'name' => 'Other Preview',
                'created_by' => $admin->id,
            ],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $admin->id,
                'is_approved' => true,
            ],
        );
        $this->actingAs($admin)
            ->get(route('admin.templates.versions.preview', [
                'template' => $template->id,
                'version' => $otherTemplate->versions->first()->id,
            ]))
            ->assertNotFound();
    }
}
