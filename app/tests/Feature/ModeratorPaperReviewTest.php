<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Examination;
use App\Models\GeneratedArtifact;
use App\Models\RenderRequest;
use App\Models\ReviewDecision;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\User;
use App\Services\ExaminationService;
use App\Services\TemplateLayoutSettings;
use App\Services\TemplateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ModeratorPaperReviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_lecturer_can_submit_generated_paper_and_moderator_can_review_its_pdf(): void
    {
        Storage::fake('local');
        [$lecturer, $moderator, $paper, $revision, $artifact] = $this->createPaperWithPdf();

        $this->actingAs($lecturer)
            ->post(route('lecturer.exam-papers.submit-for-review', $paper->id))
            ->assertRedirect(route('lecturer.exam-papers.index'))
            ->assertSessionHas('success', 'Examination paper submitted for moderation.');

        $reviewCaseId = (int) DB::table('review_cases')->value('id');
        $this->assertDatabaseHas('review_cases', [
            'id' => $reviewCaseId,
            'case_type' => 'examination_revision',
            'target_examination_revision_id' => $revision->id,
            'status' => 'pending',
        ]);
        $this->assertDatabaseHas('examinations', ['id' => $paper->id, 'status' => 'pending_review']);

        $this->actingAs($lecturer)
            ->post(route('lecturer.exam-papers.submit-for-review', $paper->id))
            ->assertSessionHasErrors('paper');

        $this->actingAs($lecturer)
            ->put(route('lecturer.exam-papers.update', $paper->id), [])
            ->assertSessionHasErrors('paper');
        $this->actingAs($lecturer)
            ->delete(route('lecturer.exam-papers.destroy', $paper->id))
            ->assertSessionHasErrors('paper');

        $dashboard = $this->actingAs($moderator)
            ->get(route('moderator.dashboard'))
            ->assertOk();
        $this->assertSame(1, preg_match(
            '/<script data-page="app" type="application\/json">(.*?)<\/script>/s',
            $dashboard->getContent(),
            $questionPageJson,
        ));
        $questionPage = json_decode($questionPageJson[1], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame([], $questionPage['props']['reviewCases']);
        $this->assertSame(1, $questionPage['props']['workspaceNotifications']['count']);
        $this->assertSame(
            '/moderator/paper-reviews',
            $questionPage['props']['workspaceNotifications']['items'][0]['href'],
        );

        $paperReviewPage = $this->actingAs($moderator)
            ->get(route('moderator.paper-reviews.index'))
            ->assertOk();
        $this->assertSame(1, preg_match(
            '/<script data-page="app" type="application\/json">(.*?)<\/script>/s',
            $paperReviewPage->getContent(),
            $pageJson,
        ));
        $page = json_decode($pageJson[1], true, flags: JSON_THROW_ON_ERROR);
        $paperReview = $page['props']['reviewCases'][0];
        $this->assertSame($paper->title, $paperReview['paper']['title']);
        $this->assertSame($lecturer->name, $paperReview['paper']['lecturer']);
        $this->assertSame('/api/laravel/moderator/review-cases/'.$reviewCaseId.'/artifact', $paperReview['paper']['pdfUrl']);

        $artifactResponse = $this->actingAs($moderator)
            ->get(route('moderator.review-cases.artifact', $reviewCaseId));
        $artifactResponse->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');
        $this->actingAs($lecturer)
            ->get(route('moderator.review-cases.artifact', $reviewCaseId))
            ->assertForbidden();

        $this->actingAs($moderator)
            ->post(route('moderator.review-cases.decide', $reviewCaseId), [
                'decision' => 'approved',
                'feedback' => 'The examination paper is ready.',
                'annotations' => [[
                    'page' => 1,
                    'selectedText' => 'The highlighted title',
                    'comment' => 'Please correct this title.',
                    'color' => 'green',
                    'rects' => [[
                        'x' => 0.1,
                        'y' => 0.2,
                        'width' => 0.3,
                        'height' => 0.04,
                    ]],
                ], [
                    'page' => 1,
                    'selectedText' => 'Another highlighted phrase',
                    'rects' => [[
                        'x' => 0.2,
                        'y' => 0.3,
                        'width' => 0.25,
                        'height' => 0.04,
                    ]],
                ]],
            ])
            ->assertRedirect(route('moderator.paper-reviews.index'));

        $this->assertDatabaseHas('examinations', ['id' => $paper->id, 'status' => 'approved']);
        $this->assertDatabaseHas('review_cases', ['id' => $reviewCaseId, 'status' => 'completed']);
        $this->assertDatabaseHas('generated_artifacts', ['id' => $artifact->id, 'render_request_id' => $artifact->render_request_id]);
        $decisionRecord = ReviewDecision::query()->where('review_case_id', $reviewCaseId)->firstOrFail();
        $this->assertSame('The highlighted title', $decisionRecord->annotations[0]['selectedText']);
        $this->assertSame(0.1, $decisionRecord->annotations[0]['rects'][0]['x']);
        $this->assertSame('green', $decisionRecord->annotations[0]['color']);
        $this->assertSame('Another highlighted phrase', $decisionRecord->annotations[1]['selectedText']);

        $this->actingAs($moderator)
            ->get(route('moderator.review-cases.artifact', $reviewCaseId))
            ->assertNotFound();

        $this->actingAs($lecturer)
            ->get(route('lecturer.exam-papers.index'))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Lecturer/ExamPapers/Index')
                ->where('papers.0.reviewStatus', 'approved')
                ->where('workspaceNotifications.count', 1)
                ->where('workspaceNotifications.items.0.title', 'Exam paper approved')
                ->where('workspaceNotifications.items.0.href', '/lecturer/exam-papers/'.$paper->id.'/edit')
                ->where('papers.0.hasReviewNotes', true))
            ->assertDontSee('The examination paper is ready.')
            ->assertDontSee('The highlighted title')
            ->assertDontSee('Please correct this title.');

        $this->actingAs($lecturer)
            ->get(route('lecturer.exam-papers.edit', $paper->id))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Lecturer/ExamPapers/Edit')
                ->where('review.status', 'approved')
                ->where('review.revisionNumber', $revision->revision_number)
                ->where('review.pdfUrl', route('lecturer.exam-papers.artifacts.download', [
                    'paper' => $paper->id,
                    'artifact' => $artifact->id,
                    'inline' => 1,
                ]))
                ->where('review.pdfDownloadUrl', route('lecturer.exam-papers.artifacts.download', [
                    'paper' => $paper->id,
                    'artifact' => $artifact->id,
                    'inline' => 0,
                ]))
                ->where('review.feedback', 'The examination paper is ready.')
                ->where('review.annotations.0.selectedText', 'The highlighted title')
                ->where('review.annotations.0.comment', 'Please correct this title.')
                ->where('review.annotations.1.selectedText', 'Another highlighted phrase'));
    }

    public function test_paper_must_have_a_generated_pdf_before_submission(): void
    {
        [$lecturer, , $paper] = $this->createPaperWithPdf(generatePdf: false);

        $this->actingAs($lecturer)
            ->post(route('lecturer.exam-papers.submit-for-review', $paper->id))
            ->assertSessionHasErrors('paper');

        $this->assertDatabaseCount('review_cases', 0);
        $this->assertDatabaseHas('examinations', ['id' => $paper->id, 'status' => 'draft']);
    }

    #[DataProvider('nonApprovalPaperDecisions')]
    public function test_moderator_can_record_non_approval_paper_decisions(string $decision): void
    {
        [$lecturer, $moderator, $paper] = $this->createPaperWithPdf();
        $this->actingAs($lecturer)
            ->post(route('lecturer.exam-papers.submit-for-review', $paper->id));
        $reviewCaseId = (int) DB::table('review_cases')->value('id');

        $this->actingAs($moderator)
            ->post(route('moderator.review-cases.decide', $reviewCaseId), [
                'decision' => $decision,
                'feedback' => 'Please address the review feedback.',
            ])
            ->assertRedirect(route('moderator.paper-reviews.index'));

        $this->assertDatabaseHas('examinations', ['id' => $paper->id, 'status' => $decision]);
        $this->assertDatabaseHas('review_cases', ['id' => $reviewCaseId, 'status' => 'completed']);
        $this->assertDatabaseHas('review_decisions', [
            'review_case_id' => $reviewCaseId,
            'decision' => $decision,
            'feedback_comments' => 'Please address the review feedback.',
        ]);
    }

    public static function nonApprovalPaperDecisions(): array
    {
        return [
            'request revision' => ['revision_requested'],
            'reject paper' => ['rejected'],
        ];
    }

    /**
     * @return array{0: User, 1: User, 2: Examination, 3: \App\Models\ExaminationRevision, 4: ?GeneratedArtifact}
     */
    private function createPaperWithPdf(bool $generatePdf = true): array
    {
        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);
        $lecturer = User::create([
            'name' => 'Paper Lecturer',
            'email' => 'paper.lecturer@example.edu',
            'password' => Hash::make('Password123!'),
            'status' => 'active',
        ]);
        $moderator = User::create([
            'name' => 'Paper Moderator',
            'email' => 'paper.moderator@example.edu',
            'password' => Hash::make('Password123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $lecturer->id, 'role_id' => $lecturerRole->id]);
        RoleAssignment::create(['user_id' => $moderator->id, 'role_id' => $moderatorRole->id]);

        $course = Course::create(['code' => 'CS101', 'title' => 'Computing']);
        $template = app(TemplateService::class)->createTemplateDefinition(
            [
                'code' => 'PAPER-REVIEW',
                'name' => 'Paper Review Template',
                'created_by' => $lecturer->id,
            ],
            [
                'layout_settings_json' => app(TemplateLayoutSettings::class)->defaults(),
                'created_by' => $lecturer->id,
                'is_approved' => true,
            ],
        );
        $templateVersion = $template->versions->firstOrFail();
        $paper = app(ExaminationService::class)->createExamination([
            'course_id' => $course->id,
            'creator_id' => $lecturer->id,
            'title' => 'Final Examination',
        ], [
            'template_version_id' => $templateVersion->id,
            'created_by' => $lecturer->id,
            'paper_meta' => ['semester_name' => 'A261', 'session' => '2026/2027'],
        ]);
        $revision = $paper->currentRevision;
        $artifact = null;

        if ($generatePdf) {
            $renderRequest = RenderRequest::create([
                'examination_revision_id' => $revision->id,
                'template_version_id' => $templateVersion->id,
                'requested_by' => $lecturer->id,
                'request_type' => 'final_pdf',
                'status' => 'completed',
            ]);
            Storage::disk('local')->put('papers/final.pdf', '%PDF-1.4 test');
            $artifact = GeneratedArtifact::create([
                'render_request_id' => $renderRequest->id,
                'file_path' => 'papers/final.pdf',
                'disk' => 'local',
                'mime_type' => 'application/pdf',
                'file_size_bytes' => 13,
                'created_at' => now(),
            ]);
            $paper->update(['status' => 'generated']);
        }

        return [$lecturer, $moderator, $paper, $revision, $artifact];
    }
}
