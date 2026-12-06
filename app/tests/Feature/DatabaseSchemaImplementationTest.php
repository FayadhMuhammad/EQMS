<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class DatabaseSchemaImplementationTest extends TestCase
{
    use RefreshDatabase;

    /**
     * List of all 31 candidate physical schema tables approved in Phase 07A.
     */
    public array $tablesToTest = [
        // Identity & Settings (4)
        'users',
        'roles',
        'role_assignments',
        'personal_settings',

        // Academic Hierarchy (7)
        'institutions',
        'departments',
        'courses',
        'academic_sessions',
        'course_offerings',
        'topics',
        'clos',

        // Question Bank & Revisions (6)
        'questions',
        'question_types',
        'question_revisions',
        'question_revision_clos',
        'question_revision_topics',
        'question_participations',

        // Template Definitions & Versions (2)
        'template_definitions',
        'template_versions',

        // Examination Assembly & Revisions (5)
        'examinations',
        'examination_revisions',
        'examination_sections',
        'question_selections',
        'collaboration_memberships',

        // Moderation & Workflow (4)
        'review_cases',
        'review_assignments',
        'review_decisions',
        'state_transitions',

        // Document Generation (2)
        'render_requests',
        'generated_artifacts',

        // Audit & Security (1)
        'audit_events',
    ];

    /**
     * Test that all 31 tables exist in the schema.
     */
    public function test_all_31_physical_schema_tables_exist(): void
    {
        foreach ($this->tablesToTest as $table) {
            $this->assertTrue(
                Schema::hasTable($table),
                "Failed asserting that table [{$table}] exists in the database schema."
            );
        }
    }

    /**
     * Test specific column definitions and constraints on key tables.
     */
    public function test_schema_column_structures_and_indexes(): void
    {
        // Check users table columns
        $this->assertTrue(Schema::hasColumns('users', ['id', 'name', 'email', 'password', 'status', 'email_verified_at', 'created_at', 'updated_at']));

        // Check question_revisions table columns
        $this->assertTrue(Schema::hasColumns('question_revisions', [
            'id', 'question_id', 'revision_number', 'question_type_id', 'prompt_text',
            'suggested_answer', 'marking_scheme', 'default_marks', 'difficulty_level',
            'created_by', 'change_reason', 'created_at'
        ]));

        // Check examination_revisions table columns
        $this->assertTrue(Schema::hasColumns('examination_revisions', [
            'id', 'examination_id', 'revision_number', 'template_version_id',
            'instructions_text', 'duration_minutes', 'total_marks', 'created_by',
            'change_summary', 'created_at'
        ]));

        // Check question_selections table columns
        $this->assertTrue(Schema::hasColumns('question_selections', [
            'id', 'examination_section_id', 'question_revision_id', 'sequence_order',
            'allocated_marks_override', 'display_instructions', 'created_at', 'updated_at'
        ]));

        // Check template_versions table columns
        $this->assertTrue(Schema::hasColumns('template_versions', [
            'id', 'template_definition_id', 'version_number', 'layout_settings_json',
            'created_by', 'is_approved', 'is_draft', 'created_at'
        ]));

        // Check generated_artifacts table columns
        $this->assertTrue(Schema::hasColumns('generated_artifacts', [
            'id', 'render_request_id', 'file_path', 'disk', 'mime_type',
            'file_size_bytes', 'sha256_checksum', 'confidentiality_classification', 'created_at'
        ]));
    }

    /**
     * Test structural referential integrity and foreign key enforcement.
     */
    public function test_foreign_key_referential_integrity(): void
    {
        $userId = DB::table('users')->insertGetId([
            'name' => 'Dr. Test Lecturer',
            'email' => 'lecturer@example.com',
            'password' => 'secret_hash',
            'status' => 'active',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $courseId = DB::table('courses')->insertGetId([
            'code' => 'STIW3054',
            'title' => 'Real-Time Software Engineering',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $questionId = DB::table('questions')->insertGetId([
            'course_id' => $courseId,
            'author_id' => $userId,
            'status' => 'draft',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $qRevId = DB::table('question_revisions')->insertGetId([
            'question_id' => $questionId,
            'revision_number' => 1,
            'prompt_text' => 'Explain real-time concurrency mechanisms.',
            'default_marks' => 10.00,
            'created_by' => $userId,
            'created_at' => now(),
        ]);

        $this->assertGreaterThan(0, $userId);
        $this->assertGreaterThan(0, $courseId);
        $this->assertGreaterThan(0, $questionId);
        $this->assertGreaterThan(0, $qRevId);

        // Attempting to insert a question_revision with a non-existent question_id should fail foreign key check
        $this->expectException(\Illuminate\Database\QueryException::class);
        DB::table('question_revisions')->insert([
            'question_id' => 999999, // Invalid FK
            'revision_number' => 1,
            'prompt_text' => 'Invalid FK prompt',
            'default_marks' => 5.00,
            'created_by' => $userId,
            'created_at' => now(),
        ]);
    }

    /**
     * Test revision pinning behavior in examination paper assembly.
     */
    public function test_examination_question_revision_pinning(): void
    {
        $authorId = DB::table('users')->insertGetId([
            'name' => 'Dr. Author',
            'email' => 'author@uum.edu.my',
            'password' => 'hashed_password',
            'status' => 'active',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $courseId = DB::table('courses')->insertGetId([
            'code' => 'STIW2013',
            'title' => 'Requirements Engineering',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Create Question
        $questionId = DB::table('questions')->insertGetId([
            'course_id' => $courseId,
            'author_id' => $authorId,
            'status' => 'approved',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Question Revision 1
        $qRev1Id = DB::table('question_revisions')->insertGetId([
            'question_id' => $questionId,
            'revision_number' => 1,
            'prompt_text' => 'Original prompt for Q1.',
            'default_marks' => 15.00,
            'created_by' => $authorId,
            'created_at' => now(),
        ]);

        // Create Examination
        $examId = DB::table('examinations')->insertGetId([
            'course_id' => $courseId,
            'title' => 'Midterm Examination 2026',
            'creator_id' => $authorId,
            'status' => 'in_review',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Examination Revision 1
        $examRev1Id = DB::table('examination_revisions')->insertGetId([
            'examination_id' => $examId,
            'revision_number' => 1,
            'total_marks' => 15.00,
            'created_by' => $authorId,
            'created_at' => now(),
        ]);

        // Section A
        $sectionId = DB::table('examination_sections')->insertGetId([
            'examination_revision_id' => $examRev1Id,
            'section_code' => 'Section A',
            'sequence_order' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Select Question Revision 1 into Section A
        $selectionId = DB::table('question_selections')->insertGetId([
            'examination_section_id' => $sectionId,
            'question_revision_id' => $qRev1Id, // Pinned to Rev 1!
            'sequence_order' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Later, Question is edited -> Question Revision 2 is created
        $qRev2Id = DB::table('question_revisions')->insertGetId([
            'question_id' => $questionId,
            'revision_number' => 2,
            'prompt_text' => 'Updated prompt for Q1 in revision 2.',
            'default_marks' => 20.00,
            'created_by' => $authorId,
            'created_at' => now(),
        ]);

        // Verify that the exam section selection still points to Question Revision 1
        $selection = DB::table('question_selections')->where('id', $selectionId)->first();
        $this->assertEquals($qRev1Id, $selection->question_revision_id);
        $this->assertNotEquals($qRev2Id, $selection->question_revision_id);

        $pinnedRevision = DB::table('question_revisions')->where('id', $selection->question_revision_id)->first();
        $this->assertEquals('Original prompt for Q1.', $pinnedRevision->prompt_text);
    }

    /**
     * Test that migration rollback and reapplication execute cleanly.
     */
    public function test_migrations_rollback_and_reapplication_succeed(): void
    {
        // Execute rollback for all batches
        $rollbackExitCode = \Illuminate\Support\Facades\Artisan::call('migrate:rollback');
        $this->assertEquals(0, $rollbackExitCode);

        // Verify that tables have been dropped
        $this->assertFalse(Schema::hasTable('generated_artifacts'));
        $this->assertFalse(Schema::hasTable('examination_revisions'));
        $this->assertFalse(Schema::hasTable('question_revisions'));

        // Re-apply migrations
        $migrateExitCode = \Illuminate\Support\Facades\Artisan::call('migrate');
        $this->assertEquals(0, $migrateExitCode);

        // Verify that tables exist again
        foreach ($this->tablesToTest as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }
    }
}
