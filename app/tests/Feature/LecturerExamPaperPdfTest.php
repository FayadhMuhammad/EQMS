<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\QuestionPart;
use App\Models\QuestionRevisionOption;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\User;
use App\Services\ExaminationService;
use App\Services\LatexCompilerService;
use App\Services\QuestionService;
use App\Services\TemplateLayoutSettings;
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
        $logoPath = 'template-logos/'.Str::uuid().'.png';
        Storage::disk('local')->put($logoPath, 'test-logo');
        $latestSettings = app(TemplateLayoutSettings::class)->defaults();
        $latestSettings['page']['margins']['left'] = 4;
        $latestSettings['logo_path'] = $logoPath;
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
                    'semester_name' => 'FIRST SEMESTER',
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

        $compiler = Mockery::mock(LatexCompilerService::class);
        $compiler->shouldReceive('compile')->once()->andReturnUsing(
            function (\Closure $tex, array $assets): string {
                $source = $tex(null);
                $this->assertStringContainsString('14 OCTOBER 2026', $source);
                $this->assertStringContainsString('2.30 P.M. - 5.00 P.M. (2 1/2 HOURS)', $source);
                $this->assertStringContainsString('CSCI204', $source);
                $this->assertStringContainsString('left=4cm', $source);
                $this->assertStringContainsString('Explain \\textbf{secure coding}.', $source);
                $this->assertStringContainsString('\\item The statement is \\textbf{correct} and not associated with an animal.', $source);
                $this->assertStringContainsString('\\item The statement is incorrect.', $source);
                $this->assertStringNotContainsString('is_correct', $source);
                $this->assertStringContainsString('Give one example.', $source);
                $this->assertStringContainsString('\\AnswerBlank{4}', $source);
                $this->assertStringContainsString(
                    '\\includegraphics[width=5cm,height=2cm,keepaspectratio]{template-logo}',
                    $source,
                );
                $this->assertEqualsCanonicalizing(['components.tex', 'template-logo.png'], array_keys($assets));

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
        $this->assertDatabaseHas('generated_artifacts', [
            'mime_type' => 'application/pdf',
            'sha256_checksum' => hash('sha256', "%PDF-1.7\nUUM exam"),
        ]);

        $artifactId = DB::table('generated_artifacts')->value('id');
        $this->actingAs($lecturer)
            ->get(route('lecturer.exam-papers.artifacts.download', [
                'paper' => $exam->id,
                'artifact' => $artifactId,
            ]))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('Content-Disposition', 'inline; filename="examination-paper-'.$exam->id.'.pdf"');

        $savedState = [
            'details' => [
                'courseId' => $course->id,
                'examType' => 'FINAL EXAMINATION',
                'semesterName' => 'FIRST SEMESTER',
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
                ->where('paper.latestPdfUrl', null)
                ->where('generatedPdfs.0.revisionNumber', 1)
                ->where('generatedPdfs.0.url', route('lecturer.exam-papers.artifacts.download', [
                    'paper' => $exam->id,
                    'artifact' => $artifactId,
                    'inline' => 1,
                ])));

        $savedState['details']['session'] = '2027/2028';
        $this->put(route('lecturer.exam-papers.update', $exam->id), $savedState)
            ->assertRedirect(route('lecturer.exam-papers.edit', $exam->id));
        $this->assertSame(2, DB::table('examination_revisions')->where('examination_id', $exam->id)->count());
    }
}
