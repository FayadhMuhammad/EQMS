<?php

namespace Tests\Feature;

use App\Models\Clo;
use App\Models\Course;
use App\Models\Question;
use App\Models\TemplateDefinition;
use App\Models\Topic;
use App\Models\User;
use App\Services\AuditService;
use App\Services\ExaminationService;
use App\Services\ModerationService;
use App\Services\QuestionService;
use App\Services\TemplateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ServiceLayerTest extends TestCase
{
    use RefreshDatabase;

    protected QuestionService $questionService;
    protected ExaminationService $examinationService;
    protected TemplateService $templateService;
    protected ModerationService $moderationService;
    protected AuditService $auditService;

    protected function setUp(): void
    {
        parent::setUp();

        $this->questionService = new QuestionService();
        $this->examinationService = new ExaminationService();
        $this->templateService = new TemplateService();
        $this->moderationService = new ModerationService();
        $this->auditService = new AuditService();
    }

    public function test_question_service_creates_question_and_revisions(): void
    {
        $author = User::create(['name' => 'Lecturer 1', 'email' => 'lec1@example.com', 'password' => 'secret']);
        $course = Course::create(['code' => 'STIW2013', 'title' => 'Requirements Engineering']);
        $clo = Clo::create(['course_id' => $course->id, 'code' => 'CLO1', 'description' => 'Elicitation']);
        $topic = Topic::create(['course_id' => $course->id, 'code' => 'T01', 'name' => 'Interviews']);

        // 1. Create question with initial revision
        $question = $this->questionService->createQuestion(
            questionData: [
                'course_id' => $course->id,
                'author_id' => $author->id,
                'status' => 'draft',
            ],
            initialRevisionData: [
                'prompt_text' => 'What is a functional requirement?',
                'suggested_answer' => 'A requirement specifying system behavior.',
                'default_marks' => 5.00,
            ],
            cloIds: [$clo->id],
            topicIds: [$topic->id]
        );

        $this->assertNotNull($question->id);
        $this->assertEquals(1, $question->revisions()->count());

        $rev1 = $question->currentRevision;
        $this->assertEquals(1, $rev1->revision_number);
        $this->assertEquals('What is a functional requirement?', $rev1->prompt_text);
        $this->assertEquals(1, $rev1->clos()->count());
        $this->assertEquals(1, $rev1->topics()->count());

        // 2. Create subsequent revision without mutating Rev 1
        $rev2 = $this->questionService->createRevision(
            question: $question,
            revisionData: [
                'prompt_text' => 'Define functional vs non-functional requirements.',
                'suggested_answer' => 'Functional = behavior; Non-functional = quality attributes.',
                'default_marks' => 10.00,
                'created_by' => $author->id,
                'change_reason' => 'Expanded prompt scope for midterm.',
            ]
        );

        $this->assertEquals(2, $rev2->revision_number);
        $this->assertEquals('Define functional vs non-functional requirements.', $rev2->prompt_text);

        // Verify Rev 1 was not overwritten
        $rev1Reloaded = $question->revisions()->where('revision_number', 1)->first();
        $this->assertEquals('What is a functional requirement?', $rev1Reloaded->prompt_text);
        $this->assertEquals('5.00', $rev1Reloaded->default_marks);

        // Verify question current_revision_id was updated to Rev 2
        $this->assertEquals($rev2->id, $question->fresh()->current_revision_id);
    }

    public function test_question_service_rolls_back_on_failure(): void
    {
        $author = User::create(['name' => 'Lecturer 2', 'email' => 'lec2@example.com', 'password' => 'secret']);
        $course = Course::create(['code' => 'STIW3001', 'title' => 'Software Testing']);

        $initialQuestionsCount = Question::count();

        try {
            $this->questionService->createQuestion(
                questionData: ['course_id' => $course->id, 'author_id' => $author->id],
                initialRevisionData: [
                    'prompt_text' => 'Invalid marks prompt',
                    'default_marks' => -10.00, // Invalid invariant
                ]
            );
            $this->fail('Expected InvalidArgumentException was not thrown.');
        } catch (\InvalidArgumentException $e) {
            $this->assertStringContainsString('Marks cannot be negative', $e->getMessage());
        }

        $this->assertEquals($initialQuestionsCount, Question::count());
    }

    public function test_examination_service_assembles_paper_and_pins_revisions(): void
    {
        $author = User::create(['name' => 'Dr. Examiner', 'email' => 'exam@example.com', 'password' => 'secret']);
        $course = Course::create(['code' => 'STIW3054', 'title' => 'Real-Time Software Engineering']);

        // Create Question with Rev 1
        $question = $this->questionService->createQuestion(
            ['course_id' => $course->id, 'author_id' => $author->id],
            ['prompt_text' => 'Historical Question Prompt v1', 'default_marks' => 10.00]
        );
        $qRev1 = $question->currentRevision;

        // Create Examination
        $exam = $this->examinationService->createExamination([
            'course_id' => $course->id,
            'creator_id' => $author->id,
            'title' => 'Real-Time Final Examination',
        ]);

        $examRevision = $exam->currentRevision;
        $this->assertEquals(1, $examRevision->revision_number);

        // Add Section A
        $section = $this->examinationService->addSection($examRevision, [
            'section_code' => 'Section A',
            'title' => 'Short Answers',
        ]);
        $this->assertEquals(1, $section->sequence_order);

        // Add Question Selection pinned to Question Revision 1
        $selection = $this->examinationService->addQuestionSelection($section, $qRev1, 10.00);
        $this->assertEquals($qRev1->id, $selection->question_revision_id);

        // Later: Author updates question in question bank -> Rev 2
        $qRev2 = $this->questionService->createRevision($question, [
            'prompt_text' => 'New Question Prompt v2',
            'created_by' => $author->id,
            'default_marks' => 12.00,
        ]);

        // Verify the examination selection STILL points to Rev 1 and displays Rev 1 content
        $selectionReloaded = $selection->fresh(['questionRevision']);
        $this->assertEquals($qRev1->id, $selectionReloaded->question_revision_id);
        $this->assertNotEquals($qRev2->id, $selectionReloaded->question_revision_id);
        $this->assertEquals('Historical Question Prompt v1', $selectionReloaded->questionRevision->prompt_text);
    }

    public function test_template_service_manages_definitions_and_versions(): void
    {
        $admin = User::create(['name' => 'Admin User', 'email' => 'admin_tpl@example.com', 'password' => 'secret']);

        $definition = $this->templateService->createTemplateDefinition(
            definitionData: [
                'code' => 'UUM-MIDTERM-2026',
                'name' => 'UUM Midterm Standard',
                'created_by' => $admin->id,
            ],
            initialVersionData: [
                'layout_settings_json' => ['page_size' => 'A4', 'columns' => 1],
                'is_approved' => false,
            ]
        );

        $this->assertEquals(1, $definition->versions()->count());
        $v1 = $definition->versions()->first();
        $this->assertEquals(1, $v1->version_number);
        $this->assertFalse($v1->is_approved);

        // Create approved v2
        $v2 = $this->templateService->createTemplateVersion(
            definition: $definition,
            layoutSettings: ['page_size' => 'A4', 'columns' => 2],
            createdBy: $admin->id,
            isApproved: true
        );

        $this->assertEquals(2, $v2->version_number);
        $this->assertTrue($v2->is_approved);

        // Active version should be v2
        $activeVersion = $this->templateService->getActiveVersion($definition);
        $this->assertEquals(2, $activeVersion->version_number);
    }

    public function test_moderation_service_workflows(): void
    {
        $moderator = User::create(['name' => 'Moderator 1', 'email' => 'mod1@example.com', 'password' => 'secret']);
        $course = Course::create(['code' => 'STIW3000', 'title' => 'Course']);
        $question = $this->questionService->createQuestion(
            ['course_id' => $course->id, 'author_id' => $moderator->id],
            ['prompt_text' => 'Sample Prompt']
        );

        $rev = $question->currentRevision;

        // 1. Create review case
        $case = $this->moderationService->createQuestionReviewCase($rev);
        $this->assertEquals('pending', $case->status);

        // 2. Assign moderator
        $assignment = $this->moderationService->assignModerator($case, $moderator->id);
        $this->assertEquals('active', $assignment->status);
        $this->assertEquals('in_review', $case->fresh()->status);

        // 3. Record decision
        $decision = $this->moderationService->recordDecision($case, $moderator->id, 'approved', 'All criteria satisfied.');
        $this->assertEquals('approved', $decision->decision);
        $this->assertEquals('completed', $case->fresh()->status);

        // 4. Record state transition
        $transition = $this->moderationService->recordStateTransition(
            targetType: 'question_revision',
            targetId: $rev->id,
            priorState: 'in_review',
            resultingState: 'approved',
            actorId: $moderator->id,
            reason: 'Formal approval'
        );

        $this->assertEquals('approved', $transition->resulting_state);
    }

    public function test_audit_service_sanitizes_sensitive_and_confidential_payloads(): void
    {
        $actor = User::create(['name' => 'Actor', 'email' => 'actor@example.com', 'password' => 'secret']);

        $event = $this->auditService->record(
            eventType: 'auth.attempt',
            targetType: 'User',
            targetId: $actor->id,
            payload: [
                'email' => 'actor@example.com',
                'password' => 'super_secret_plain_text',
                'password_confirmation' => 'super_secret_plain_text',
                'token' => 'bearer_12345',
                'suggested_answer' => 'Confidential exam model answer key',
                'marking_scheme' => 'Confidential rubric',
                'ip' => '127.0.0.1',
            ],
            actorId: $actor->id
        );

        $payload = $event->payload_json;

        // Verifications
        $this->assertEquals('actor@example.com', $payload['email']);
        $this->assertEquals('127.0.0.1', $payload['ip']);

        // Sensitive credentials must be REDACTED
        $this->assertEquals('[REDACTED]', $payload['password']);
        $this->assertEquals('[REDACTED]', $payload['password_confirmation']);
        $this->assertEquals('[REDACTED]', $payload['token']);

        // Confidential exam answers and rubrics must be REDACTED
        $this->assertEquals('[REDACTED]', $payload['suggested_answer']);
        $this->assertEquals('[REDACTED]', $payload['marking_scheme']);
    }
}
