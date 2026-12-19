<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\GeneratedArtifact;
use App\Models\QuestionPart;
use App\Models\QuestionRevisionOption;
use App\Models\QuestionType;
use App\Models\RenderRequest;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\User;
use App\Services\ExaminationService;
use App\Services\LatexCompilerService;
use App\Services\QuestionService;
use App\Services\TemplateLayoutSettings;
use App\Services\TemplateStarter;
use App\Services\TemplateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Mockery;
use Tests\TestCase;

class LecturerExamPaperPdfTest extends TestCase
{
    use RefreshDatabase;

    public function test_lecturer_can_save_a_new_paper_with_its_active_template_version(): void
    {
        $role = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $lecturer = User::create([
            'name' => 'Paper Creator',
            'email' => 'paper.creator@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $lecturer->id, 'role_id' => $role->id]);
        $course = Course::create(['code' => 'CSCI101', 'title' => 'Computing Foundations']);
        $multipleChoiceType = QuestionType::create(['code' => 'MCQ', 'name' => 'Multiple Choice Question']);
        $structuredType = QuestionType::create(['code' => 'STRUCTURED', 'name' => 'Structured']);
        $template = app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => 'NEW-PAPER-EXAM',
                'name' => 'New Paper Template',
                'created_by' => $lecturer->id,
            ],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $lecturer->id,
                'is_approved' => true,
            ],
        );
        $templateVersion = $template->versions()->firstOrFail();
        app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => 'SAVED-NONCURRENT',
                'name' => 'Saved Non-current Template',
                'created_by' => $lecturer->id,
            ],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $lecturer->id,
                'is_approved' => false,
            ],
        );
        $question = app(QuestionService::class)->createQuestion(
            ['course_id' => $course->id, 'author_id' => $lecturer->id, 'status' => 'approved'],
            ['question_type_id' => $structuredType->id, 'prompt_text' => 'Explain the purpose of an assessment.', 'default_marks' => 5],
        );
        app(QuestionService::class)->createQuestion(
            ['course_id' => $course->id, 'author_id' => $lecturer->id, 'status' => 'approved'],
            ['question_type_id' => $multipleChoiceType->id, 'prompt_text' => 'Which option is correct?', 'default_marks' => 2],
        );
        app(QuestionService::class)->createQuestion(
            ['course_id' => $course->id, 'author_id' => $lecturer->id],
            ['question_type_id' => $structuredType->id, 'prompt_text' => 'This draft must not be selectable.', 'default_marks' => 1],
        );

        $this->actingAs($lecturer)
            ->get(route('lecturer.exam-papers.create'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('templates', 1)
                ->where('templates.0.id', $template->id)
                ->where('templates.0.isCurrent', true)
                ->where('initialState.details.courseId', '')
                ->has('pickerQuestions', 0));

        $response = $this->actingAs($lecturer)
            ->post(route('lecturer.exam-papers.store'), [
                'details' => [
                    'courseId' => $course->id,
                    'examType' => 'FINAL EXAMINATION',
                    'semesterName' => 'A261',
                    'session' => '2026/2027',
                    'venue' => 'EXAMINATION HALL',
                    'date' => '2026-10-14',
                    'startTime' => '14:30',
                    'durationMinutes' => 150,
                    'answerInSpace' => true,
                    'templateDefinitionId' => $template->id,
                ],
                'sections' => [[
                    'title' => 'section a',
                    'instructions' => 'Answer all questions.',
                    'questions' => [['questionRevisionId' => $question->current_revision_id]],
                ]],
            ]);

        $paperId = DB::table('examinations')->value('id');
        $response->assertSessionHasNoErrors();
        $response->assertRedirect(route('lecturer.exam-papers.edit', $paperId));
        $paperMeta = json_decode((string) DB::table('examination_revisions')->value('paper_meta'), true);
        $this->assertSame($templateVersion->id, $paperMeta['template_version_id']);
        $this->assertSame('A261', $paperMeta['semester_name']);
        $this->assertSame('2026/2027', $paperMeta['session']);
        $this->assertSame($templateVersion->id, (int) DB::table('examination_revisions')->value('template_version_id'));
        $this->assertSame('SECTION A', DB::table('examination_sections')->value('title'));
        app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => 'ANOTHER-CURRENT',
                'name' => 'Another Current Template',
                'created_by' => $lecturer->id,
            ],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $lecturer->id,
                'is_approved' => true,
            ],
        );
        $this->put(route('lecturer.exam-papers.update', $paperId), [
            'details' => [
                'courseId' => $course->id,
                'examType' => 'FINAL EXAMINATION',
                'semesterName' => 'A261',
                'session' => '2026/2027',
                'venue' => 'EXAMINATION HALL',
                'date' => '2026-10-14',
                'startTime' => '14:30',
                'durationMinutes' => 150,
                'answerInSpace' => true,
                'templateDefinitionId' => $template->id,
            ],
            'sections' => [[
                'title' => 'section a',
                'instructions' => 'Answer all questions.',
                'questions' => [['questionRevisionId' => $question->current_revision_id]],
            ]],
        ])->assertRedirect(route('lecturer.exam-papers.edit', $paperId));
        $this->assertDatabaseHas('examination_revisions', [
            'id' => DB::table('examinations')->where('id', $paperId)->value('current_revision_id'),
            'template_version_id' => $templateVersion->id,
        ]);
        $this->get(route('lecturer.exam-papers.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('papers.0.semesterName', 'A261')
                ->where('papers.0.session', '2026/2027'));
    }

    public function test_exam_paper_rejects_more_than_ten_questions_across_sections(): void
    {
        $role = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $lecturer = User::create([
            'name' => 'Question Limit Lecturer',
            'email' => 'question.limit@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $lecturer->id, 'role_id' => $role->id]);
        $course = Course::create(['code' => 'LIMIT101', 'title' => 'Question Limit Course']);
        $template = app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => 'QUESTION-LIMIT',
                'name' => 'Question Limit Template',
                'created_by' => $lecturer->id,
            ],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $lecturer->id,
                'is_approved' => true,
            ],
        );

        $questionRevisionIds = [];
        for ($index = 1; $index <= 11; $index++) {
            $question = app(QuestionService::class)->createQuestion(
                ['course_id' => $course->id, 'author_id' => $lecturer->id, 'status' => 'approved'],
                ['prompt_text' => "Question {$index}?", 'default_marks' => 1],
            );
            $questionRevisionIds[] = $question->current_revision_id;
        }

        $paperData = [
            'details' => [
                'courseId' => $course->id,
                'examType' => 'FINAL EXAMINATION',
                'semesterName' => '',
                'session' => '',
                'venue' => 'EXAMINATION HALL',
                'date' => '2026-10-14',
                'startTime' => '09:00',
                'durationMinutes' => 120,
                'answerInSpace' => true,
                'templateDefinitionId' => $template->id,
            ],
            'sections' => [
                [
                    'title' => 'Section A',
                    'instructions' => 'Answer all questions.',
                    'questions' => array_map(
                        fn (int $revisionId): array => ['questionRevisionId' => $revisionId],
                        array_slice($questionRevisionIds, 0, 6),
                    ),
                ],
                [
                    'title' => 'Section B',
                    'instructions' => 'Answer all questions.',
                    'questions' => array_map(
                        fn (int $revisionId): array => ['questionRevisionId' => $revisionId],
                        array_slice($questionRevisionIds, 6),
                    ),
                ],
            ],
        ];

        $this->actingAs($lecturer)
            ->post(route('lecturer.exam-papers.store'), $paperData)
            ->assertSessionHasErrors(['sections']);
        $this->assertDatabaseCount('examinations', 0);

        $paperData['sections'][1]['questions'] = array_slice($paperData['sections'][1]['questions'], 0, 4);
        $this->actingAs($lecturer)
            ->post(route('lecturer.exam-papers.store'), $paperData)
            ->assertSessionHasNoErrors();
        $this->assertDatabaseCount('examinations', 1);
    }

    public function test_lecturer_pdf_uses_the_saved_question_parts_and_latest_admin_template(): void
    {
        Storage::fake('local');
        $role = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $lecturer = User::create([
            'name' => 'Paper Lecturer',
            'email' => 'paper.lecturer@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $lecturer->id, 'role_id' => $role->id]);
        $course = Course::create(['code' => 'CSCI204', 'title' => 'Programming Foundations']);
        $templateService = app(TemplateService::class);
        $template = $templateService->createTemplateDefinition(
            [
                'code' => 'UUM-EXAM',
                'name' => 'UUM Examination Paper',
                'created_by' => $lecturer->id,
            ],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $lecturer->id,
                'is_approved' => true,
            ],
        );
        $previousVersion = $template->versions()->firstOrFail();
        $logoAssetId = (string) Str::uuid();
        $logoPath = 'template-logos/'.$logoAssetId.'.png';
        Storage::disk('local')->put($logoPath, 'test-logo');
        $latestSettings = app(TemplateStarter::class)->settings(
            app(TemplateLayoutSettings::class),
            $logoAssetId,
        );
        $latestSettings['page']['margins']['left'] = 4;
        $latestSettings['page']['answerSpacePerMark'] = 4;
        $latestSettings['logo_path'] = $logoPath;
        foreach ($latestSettings['cover']['elements'] as &$element) {
            if (($element['id'] ?? null) === 'cover-notice') {
                $element['content'] = 'ACTIVE ADMIN CANVAS VERSION';
            }
        }
        unset($element);
        $latestVersion = $templateService->createTemplateVersion($template, $latestSettings, $lecturer->id, true);
        $question = app(QuestionService::class)->createQuestion(
            ['course_id' => $course->id, 'author_id' => $lecturer->id],
            ['prompt_text' => '<p>Explain <strong>secure coding</strong>.</p>', 'default_marks' => 5],
        );
        $revision = $question->currentRevision;
        QuestionPart::create([
            'question_revision_id' => $revision->id,
            'sequence_order' => 1,
            'prompt_text' => '<p>Give one example.</p>',
            'marks' => 3,
            'answer_space_cm' => 4,
        ]);
        QuestionPart::create([
            'question_revision_id' => $revision->id,
            'sequence_order' => 2,
            'prompt_text' => '<p>Explain its benefit.</p>',
            'marks' => 2,
            'answer_space_cm' => null,
        ]);
        QuestionRevisionOption::create([
            'question_revision_id' => $revision->id,
            'sequence_order' => 1,
            'option_text' => '<p>The statement is <strong>correct</strong> and not associated with an animal.</p>',
            'is_correct' => true,
        ]);
        QuestionRevisionOption::create([
            'question_revision_id' => $revision->id,
            'sequence_order' => 2,
            'option_text' => '<p>The statement is incorrect.</p>',
            'is_correct' => false,
        ]);

        $exam = app(ExaminationService::class)->createExamination(
            [
                'course_id' => $course->id,
                'title' => 'CSCI204 FINAL EXAMINATION',
                'examination_date' => '2026-10-14',
                'examination_time' => '14:30',
                'venue' => 'EXAMINATION HALL',
                'creator_id' => $lecturer->id,
                'status' => 'draft',
            ],
            [
                'duration_minutes' => 150,
                'paper_meta' => [
                    'exam_type' => 'FINAL EXAMINATION',
                    'semester_name' => 'A261',
                    'session' => '2026/2027',
                    'answer_in_space' => true,
                    'template_definition_id' => $template->id,
                ],
                'created_by' => $lecturer->id,
            ],
        );
        $section = app(ExaminationService::class)->addSection($exam->currentRevision, [
            'section_code' => 'A',
            'title' => 'Section A',
            'instructions' => 'Answer all questions.',
            'sequence_order' => 1,
        ]);
        app(ExaminationService::class)->addQuestionSelection($section, $revision);
        $historicalRender = RenderRequest::create([
            'examination_revision_id' => $exam->current_revision_id,
            'template_version_id' => $previousVersion->id,
            'requested_by' => $lecturer->id,
            'request_type' => 'final_pdf',
            'status' => 'completed',
        ]);
        GeneratedArtifact::create([
            'render_request_id' => $historicalRender->id,
            'file_path' => 'papers/historical-template.pdf',
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'file_size_bytes' => 1,
            'sha256_checksum' => hash('sha256', 'historical template'),
            'confidentiality_classification' => 'confidential',
            'created_at' => now(),
        ]);
        $this->actingAs($lecturer)
            ->get(route('lecturer.exam-papers.edit', $exam->id))
            ->assertInertia(fn (Assert $page) => $page
                ->where('templates.0.versionNumber', $latestVersion->version_number)
                ->where('templates.0.answerSpacePerMark', 4));

        $compiler = Mockery::mock(LatexCompilerService::class);
        $compileCount = 0;
        $compiler->shouldReceive('compile')->twice()->andReturnUsing(
            function (\Closure $tex, array $assets) use (&$compileCount): string {
                $compileCount++;
                $source = $tex(null);
                $this->assertStringContainsString(
                    ($compileCount === 1 ? 'FIRST' : 'SECOND').' SEMESTER 2026/2027 SESSION',
                    $source,
                );
                $this->assertStringContainsString('14 OCTOBER 2026', $source);
                $this->assertStringContainsString('2.30 P.M. - 5.00 P.M. (2 1/2 HOURS)', $source);
                $this->assertStringContainsString('CSCI204', $source);
                $this->assertStringContainsString($compileCount === 1 ? 'left=4cm' : 'left=3.5cm', $source);
                $this->assertStringContainsString('ACTIVE ADMIN CANVAS VERSION', $source);
                $this->assertStringContainsString('Explain \\textbf{secure coding}.', $source);
                $this->assertStringContainsString('\\item The statement is \\textbf{correct} and not associated with an animal.', $source);
                $this->assertStringContainsString('\\item The statement is incorrect.', $source);
                $this->assertStringNotContainsString('is_correct', $source);
                $this->assertStringContainsString('Give one example.', $source);
                $this->assertStringContainsString('\\CanvasAnswerSpace{4}', $source);
                $this->assertStringContainsString(
                    '\\includegraphics[width=33.0mm,height=13.5mm,keepaspectratio]{img1.png}',
                    $source,
                );
                $this->assertEqualsCanonicalizing(['components.tex', 'img1.png'], array_keys($assets));

                return "%PDF-1.7\nUUM exam";
            },
        );
        $this->app->instance(LatexCompilerService::class, $compiler);

        $this->actingAs($lecturer)
            ->post(route('lecturer.exam-papers.generate', $exam->id))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('Content-Disposition', 'inline; filename="examination-paper-'.$exam->id.'.pdf"');

        $this->assertDatabaseHas('examinations', ['id' => $exam->id, 'status' => 'generated']);
        $this->assertDatabaseHas('render_requests', [
            'examination_revision_id' => $exam->current_revision_id,
            'template_version_id' => $latestVersion->id,
            'status' => 'completed',
            'request_type' => 'final_pdf',
        ]);
        $this->assertDatabaseHas('examination_revisions', [
            'id' => $exam->current_revision_id,
            'template_version_id' => $latestVersion->id,
        ]);
        $savedMeta = json_decode(
            (string) DB::table('examination_revisions')->where('id', $exam->current_revision_id)->value('paper_meta'),
            true,
        );
        $this->assertSame($latestVersion->id, $savedMeta['template_version_id']);
        $this->assertDatabaseHas('generated_artifacts', [
            'mime_type' => 'application/pdf',
            'sha256_checksum' => hash('sha256', "%PDF-1.7\nUUM exam"),
        ]);

        $artifactId = DB::table('generated_artifacts')->orderByDesc('id')->value('id');
        $this->actingAs($lecturer)
            ->get(route('lecturer.exam-papers.artifacts.download', [
                'paper' => $exam->id,
                'artifact' => $artifactId,
            ]))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('Content-Disposition', 'inline; filename="examination-paper-'.$exam->id.'.pdf"');

        $nextSettings = $latestSettings;
        $nextSettings['page']['margins']['left'] = 3.5;
        $nextVersion = $templateService->createTemplateVersion($template, $nextSettings, $lecturer->id, true);
        $secondSemesterMeta = json_decode(
            (string) DB::table('examination_revisions')
                ->where('id', $exam->current_revision_id)
                ->value('paper_meta'),
            true,
        );
        $secondSemesterMeta['semester_name'] = 'A262';
        DB::table('examination_revisions')
            ->where('id', $exam->current_revision_id)
            ->update(['paper_meta' => json_encode($secondSemesterMeta)]);

        $jsonResponse = $this->actingAs($lecturer)
            ->postJson(route('lecturer.exam-papers.generate', $exam->id));
        $latestArtifactId = (int) DB::table('generated_artifacts')->orderByDesc('id')->value('id');
        $jsonResponse->assertOk()
            ->assertJsonPath('previewUrl', route('lecturer.exam-papers.artifacts.download', [
                'paper' => $exam->id,
                'artifact' => $latestArtifactId,
                'inline' => 1,
            ]))
            ->assertJsonPath('downloadUrl', route('lecturer.exam-papers.artifacts.download', [
                'paper' => $exam->id,
                'artifact' => $latestArtifactId,
                'inline' => 0,
            ]));
        $this->get(route('lecturer.exam-papers.edit', $exam->id))
            ->assertInertia(fn (Assert $page) => $page
                ->where('paper.latestPdfUrl', route('lecturer.exam-papers.artifacts.download', [
                    'paper' => $exam->id,
                    'artifact' => $latestArtifactId,
                    'inline' => 1,
                ]))
                ->where('paper.latestPdfDownloadUrl', route('lecturer.exam-papers.artifacts.download', [
                    'paper' => $exam->id,
                    'artifact' => $latestArtifactId,
                    'inline' => 0,
                ])));
        $this->assertDatabaseHas('render_requests', [
            'examination_revision_id' => $exam->current_revision_id,
            'template_version_id' => $nextVersion->id,
            'status' => 'completed',
            'request_type' => 'final_pdf',
        ]);
        $this->assertDatabaseHas('examination_revisions', [
            'id' => $exam->current_revision_id,
            'template_version_id' => $nextVersion->id,
        ]);
        $replacementTemplate = app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => 'NEW-CURRENT',
                'name' => 'New Current Template',
                'created_by' => $lecturer->id,
            ],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $lecturer->id,
                'is_approved' => true,
            ],
        );
        $legacyPaperMeta = json_decode((string) DB::table('examination_revisions')
            ->where('id', $exam->current_revision_id)
            ->value('paper_meta'), true) ?? [];
        $legacyPaperMeta['semester_name'] = 'FIRST SEMESTER';
        DB::table('examination_revisions')
            ->where('id', $exam->current_revision_id)
            ->update(['paper_meta' => json_encode($legacyPaperMeta)]);
        $this->get(route('lecturer.exam-papers.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('papers.0.semesterName', 'A261')
                ->where('papers.0.generatedSemesterName', 'A261')
                ->where('papers.0.generatedSession', '2026/2027')
                ->where('papers.0.downloadUrl', route('lecturer.exam-papers.artifacts.download', [
                    'paper' => $exam->id,
                    'artifact' => $latestArtifactId,
                    'inline' => 0,
                ])));
        $this->get(route('lecturer.exam-papers.edit', $exam->id))
            ->assertInertia(fn (Assert $page) => $page
                ->where('initialState.details.semesterName', 'A261')
                ->where('generatedPdfs.0.semesterName', 'A261'));

        $legacyPaperMeta['semester_name'] = 'A261';
        DB::table('examination_revisions')
                ->where('id', $exam->current_revision_id)
                ->update(['paper_meta' => json_encode($legacyPaperMeta)]);

        $savedState = [
            'details' => [
                'courseId' => $course->id,
                'examType' => 'FINAL EXAMINATION',
                'semesterName' => 'A261',
                'session' => '2026/2027',
                'venue' => 'EXAMINATION HALL',
                'date' => '2026-10-14',
                'startTime' => '14:30',
                'durationMinutes' => 150,
                'answerInSpace' => true,
                'templateDefinitionId' => $template->id,
            ],
            'sections' => [[
                'title' => 'Section A',
                'instructions' => 'Answer all questions.',
                'questions' => [['questionRevisionId' => $revision->id]],
            ]],
        ];
        $this->put(route('lecturer.exam-papers.update', $exam->id), $savedState)
            ->assertRedirect(route('lecturer.exam-papers.edit', $exam->id));
        $newRevisionId = DB::table('examinations')->where('id', $exam->id)->value('current_revision_id');
        $this->assertNotSame($exam->current_revision_id, (int) $newRevisionId);
        $this->assertDatabaseHas('render_requests', [
            'examination_revision_id' => $exam->current_revision_id,
            'status' => 'completed',
        ]);
        $this->assertDatabaseHas('examinations', ['id' => $exam->id, 'status' => 'draft']);
        $this->get(route('lecturer.exam-papers.edit', $exam->id))
            ->assertInertia(fn (Assert $page) => $page
                ->has('templates', 2)
                ->where('templates.0.id', $replacementTemplate->id)
                ->where('templates.0.isCurrent', true)
                ->where('templates.1.id', $template->id)
                ->where('templates.1.isCurrent', false)
                ->where('paper.latestPdfUrl', null)
                ->where('generatedPdfs.0.revisionNumber', 1)
                ->where('generatedPdfs.0.semesterName', 'A261')
                ->where('generatedPdfs.0.session', '2026/2027')
                ->where('generatedPdfs.0.url', route('lecturer.exam-papers.artifacts.download', [
                    'paper' => $exam->id,
                    'artifact' => $latestArtifactId,
                    'inline' => 1,
                ])));

        $savedState['details']['session'] = '2027/2028';
        $this->put(route('lecturer.exam-papers.update', $exam->id), $savedState)
            ->assertRedirect(route('lecturer.exam-papers.edit', $exam->id));
        $this->assertSame(2, DB::table('examination_revisions')->where('examination_id', $exam->id)->count());
    }
}
