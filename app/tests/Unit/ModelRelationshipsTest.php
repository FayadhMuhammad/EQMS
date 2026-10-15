<?php

namespace Tests\Unit;

use App\Models\AcademicSession;
use App\Models\AuditEvent;
use App\Models\Clo;
use App\Models\Course;
use App\Models\CourseOffering;
use App\Models\Department;
use App\Models\Examination;
use App\Models\ExaminationRevision;
use App\Models\ExaminationSection;
use App\Models\GeneratedArtifact;
use App\Models\Institution;
use App\Models\PersonalSetting;
use App\Models\Question;
use App\Models\QuestionRevision;
use App\Models\QuestionSelection;
use App\Models\QuestionType;
use App\Models\RenderRequest;
use App\Models\ReviewAssignment;
use App\Models\ReviewCase;
use App\Models\ReviewDecision;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\StateTransition;
use App\Models\TemplateDefinition;
use App\Models\TemplateVersion;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ModelRelationshipsTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_roles_and_settings_relationships(): void
    {
        $user = User::create([
            'name' => 'Dr. Jane Doe',
            'email' => 'jane@example.com',
            'password' => 'secret',
            'status' => 'active',
        ]);

        $role = Role::create([
            'name' => 'lecturer',
            'display_name' => 'Lecturer',
            'description' => 'Course lecturer',
        ]);

        RoleAssignment::create([
            'user_id' => $user->id,
            'role_id' => $role->id,
            'assigned_by' => $user->id,
        ]);

        PersonalSetting::create([
            'user_id' => $user->id,
            'theme' => 'dark',
            'locale' => 'en',
            'email_notifications' => true,
            'preferences_json' => ['sidebar' => 'expanded'],
        ]);

        $this->assertCount(1, $user->roles);
        $this->assertEquals('lecturer', $user->roles->first()->name);
        $this->assertNotNull($user->personalSetting);
        $this->assertTrue($user->personalSetting->email_notifications);
        $this->assertIsArray($user->personalSetting->preferences_json);
        $this->assertEquals('expanded', $user->personalSetting->preferences_json['sidebar']);
    }

    public function test_academic_hierarchy_relationships(): void
    {
        $institution = Institution::create([
            'code' => 'UUM',
            'name' => 'Universiti Utara Malaysia',
        ]);

        $department = Department::create([
            'institution_id' => $institution->id,
            'code' => 'SOC',
            'name' => 'School of Computing',
        ]);

        $course = Course::create([
            'department_id' => $department->id,
            'code' => 'STIW3054',
            'title' => 'Real-Time Software Engineering',
        ]);

        $session = AcademicSession::create([
            'code' => 'A251',
            'name' => 'Semester 1 2025/2026',
        ]);

        $offering = CourseOffering::create([
            'course_id' => $course->id,
            'academic_session_id' => $session->id,
            'section_code' => 'A',
        ]);

        $topic = Topic::create([
            'course_id' => $course->id,
            'code' => 'T01',
            'name' => 'Concurrency Control',
            'sequence_order' => 1,
        ]);

        $clo = Clo::create([
            'course_id' => $course->id,
            'code' => 'CLO1',
            'description' => 'Analyze real-time synchronization',
        ]);

        $this->assertEquals($institution->id, $department->institution->id);
        $this->assertCount(1, $institution->departments);
        $this->assertEquals($department->id, $course->department->id);
        $this->assertCount(1, $course->topics);
        $this->assertCount(1, $course->clos);
        $this->assertCount(1, $course->offerings);
        $this->assertEquals($session->id, $offering->academicSession->id);
    }

    public function test_question_and_revisions_relationships(): void
    {
        $author = User::create([
            'name' => 'Author User',
            'email' => 'author@example.com',
            'password' => 'secret',
        ]);

        $course = Course::create([
            'code' => 'STIW1014',
            'title' => 'Fundamentals of Programming',
        ]);

        $type = QuestionType::create([
            'code' => 'mcq',
            'name' => 'Multiple Choice Question',
        ]);

        $question = Question::create([
            'course_id' => $course->id,
            'author_id' => $author->id,
            'status' => 'draft',
        ]);

        $revision = QuestionRevision::create([
            'question_id' => $question->id,
            'revision_number' => 1,
            'question_type_id' => $type->id,
            'prompt_text' => 'What is encapsulation?',
            'suggested_answer' => 'Hiding internal state.',
            'default_marks' => 2.50,
            'created_by' => $author->id,
            'created_at' => now(),
        ]);

        $question->update(['current_revision_id' => $revision->id]);

        $this->assertEquals($author->id, $question->author->id);
        $this->assertEquals($question->id, $revision->question->id);
        $this->assertEquals($type->id, $revision->questionType->id);
        $this->assertEquals($revision->id, $question->currentRevision->id);
        $this->assertEquals('2.50', $revision->default_marks);
    }

    public function test_examination_and_template_relationships(): void
    {
        $admin = User::create(['name' => 'Admin User', 'email' => 'admin@example.com', 'password' => 'secret']);
        $lecturer = User::create(['name' => 'Lecturer User', 'email' => 'lec@example.com', 'password' => 'secret']);
        $course = Course::create(['code' => 'STIW2024', 'title' => 'Software Architecture']);

        $template = TemplateDefinition::create([
            'code' => 'UUM-FINAL-2026',
            'name' => 'UUM Standard Final Exam Template',
            'created_by' => $admin->id,
        ]);

        $templateVersion = TemplateVersion::create([
            'template_definition_id' => $template->id,
            'version_number' => 1,
            'layout_settings_json' => ['margin' => '25mm', 'font' => 'Times New Roman'],
            'created_by' => $admin->id,
            'is_approved' => true,
            'created_at' => now(),
        ]);

        $this->assertTrue($templateVersion->is_approved);
        $this->assertIsArray($templateVersion->layout_settings_json);
        $this->assertEquals('25mm', $templateVersion->layout_settings_json['margin']);
        $this->assertEquals($template->id, $templateVersion->templateDefinition->id);

        $exam = Examination::create([
            'course_id' => $course->id,
            'title' => 'Architecture Final Exam',
            'creator_id' => $lecturer->id,
        ]);

        $examRevision = ExaminationRevision::create([
            'examination_id' => $exam->id,
            'revision_number' => 1,
            'template_version_id' => $templateVersion->id,
            'instructions_text' => 'Answer all questions.',
            'total_marks' => 100.00,
            'created_by' => $lecturer->id,
            'created_at' => now(),
        ]);

        $section = ExaminationSection::create([
            'examination_revision_id' => $examRevision->id,
            'section_code' => 'Section A',
            'sequence_order' => 1,
        ]);

        $question = Question::create(['course_id' => $course->id, 'author_id' => $lecturer->id]);
        $qRev = QuestionRevision::create([
            'question_id' => $question->id,
            'revision_number' => 1,
            'prompt_text' => 'Define microservices architecture.',
            'default_marks' => 20.00,
            'created_by' => $lecturer->id,
            'created_at' => now(),
        ]);

        $selection = QuestionSelection::create([
            'examination_section_id' => $section->id,
            'question_revision_id' => $qRev->id,
            'sequence_order' => 1,
            'allocated_marks_override' => 20.00,
        ]);

        $this->assertEquals($templateVersion->id, $examRevision->templateVersion->id);
        $this->assertEquals($examRevision->id, $section->examinationRevision->id);
        $this->assertEquals($section->id, $selection->section->id);
        $this->assertEquals($qRev->id, $selection->questionRevision->id);
        $this->assertEquals('Define microservices architecture.', $selection->questionRevision->prompt_text);
    }

    public function test_moderation_and_audit_relationships(): void
    {
        $user = User::create(['name' => 'Moderator', 'email' => 'mod@example.com', 'password' => 'secret']);
        $course = Course::create(['code' => 'STIW3000', 'title' => 'Test Course']);
        $question = Question::create(['course_id' => $course->id, 'author_id' => $user->id]);
        $qRev = QuestionRevision::create([
            'question_id' => $question->id,
            'revision_number' => 1,
            'prompt_text' => 'Prompt',
            'created_by' => $user->id,
            'created_at' => now(),
        ]);

        $case = ReviewCase::create([
            'case_type' => 'question_revision',
            'target_question_revision_id' => $qRev->id,
            'status' => 'pending',
        ]);

        $assignment = ReviewAssignment::create([
            'review_case_id' => $case->id,
            'moderator_id' => $user->id,
            'status' => 'active',
        ]);

        $decision = ReviewDecision::create([
            'review_case_id' => $case->id,
            'moderator_id' => $user->id,
            'decision' => 'approved',
            'feedback_comments' => 'Looks good',
            'is_private_note' => false,
            'created_at' => now(),
        ]);

        $transition = StateTransition::create([
            'target_type' => 'question_revision',
            'target_id' => $qRev->id,
            'prior_state' => 'submitted',
            'resulting_state' => 'approved',
            'actor_id' => $user->id,
            'created_at' => now(),
        ]);

        $audit = AuditEvent::create([
            'actor_id' => $user->id,
            'event_type' => 'question.approved',
            'target_type' => 'QuestionRevision',
            'target_id' => $qRev->id,
            'payload_json' => ['decision' => 'approved'],
            'created_at' => now(),
        ]);

        $this->assertEquals($qRev->id, $case->targetQuestionRevision->id);
        $this->assertEquals($user->id, $assignment->moderator->id);
        $this->assertEquals($case->id, $decision->reviewCase->id);
        $this->assertFalse($decision->is_private_note);
        $this->assertEquals($user->id, $transition->actor->id);
        $this->assertEquals($user->id, $audit->actor->id);
        $this->assertIsArray($audit->payload_json);
    }
}
