<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('examinations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('course_id')->constrained('courses')->onDelete('restrict');
            $table->foreignId('academic_session_id')->nullable()->constrained('academic_sessions')->onDelete('restrict');
            $table->foreignId('course_offering_id')->nullable()->constrained('course_offerings')->onDelete('restrict');
            $table->string('title', 255);
            $table->string('examination_session_label', 100)->nullable();
            $table->string('confidentiality_classification', 50)->default('confidential');
            $table->foreignId('creator_id')->constrained('users')->onDelete('restrict');
            $table->string('status', 50)->default('draft');
            $table->unsignedBigInteger('current_revision_id')->nullable();
            $table->timestamps();

            $table->index(['course_id', 'status']);
            $table->index('creator_id');
        });

        Schema::create('examination_revisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('examination_id')->constrained('examinations')->onDelete('cascade');
            $table->unsignedInteger('revision_number');
            $table->foreignId('template_version_id')->nullable()->constrained('template_versions')->onDelete('restrict');
            $table->text('instructions_text')->nullable();
            $table->unsignedInteger('duration_minutes')->nullable();
            $table->decimal('total_marks', 6, 2)->default(0.00);
            $table->foreignId('created_by')->constrained('users')->onDelete('restrict');
            $table->text('change_summary')->nullable();
            $table->timestamp('created_at');

            $table->unique(['examination_id', 'revision_number']);
        });

        Schema::table('examinations', function (Blueprint $table) {
            $table->foreign('current_revision_id')->references('id')->on('examination_revisions')->onDelete('set null');
        });

        Schema::create('examination_sections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('examination_revision_id')->constrained('examination_revisions')->onDelete('cascade');
            $table->string('section_code', 50);
            $table->string('title', 255)->nullable();
            $table->text('instructions')->nullable();
            $table->unsignedInteger('sequence_order')->default(1);
            $table->decimal('section_marks', 6, 2)->nullable();
            $table->timestamps();

            $table->unique(['examination_revision_id', 'sequence_order'], 'es_revision_seq_unique');
        });

        Schema::create('question_selections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('examination_section_id')->constrained('examination_sections')->onDelete('cascade');
            $table->foreignId('question_revision_id')->constrained('question_revisions')->onDelete('restrict');
            $table->unsignedInteger('sequence_order')->default(1);
            $table->decimal('allocated_marks_override', 5, 2)->nullable();
            $table->text('display_instructions')->nullable();
            $table->timestamps();

            $table->unique(['examination_section_id', 'sequence_order'], 'qs_section_seq_unique');
            $table->index('question_revision_id');
        });

        Schema::create('collaboration_memberships', function (Blueprint $table) {
            $table->id();
            $table->foreignId('examination_id')->nullable()->constrained('examinations')->onDelete('cascade');
            $table->foreignId('topic_id')->nullable()->constrained('topics')->onDelete('cascade');
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
            $table->string('role', 50)->default('collaborator');
            $table->foreignId('assigned_by')->nullable()->constrained('users')->onDelete('set null');
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('collaboration_memberships');
        Schema::dropIfExists('question_selections');
        Schema::dropIfExists('examination_sections');

        Schema::table('examinations', function (Blueprint $table) {
            $table->dropForeign(['current_revision_id']);
        });

        Schema::dropIfExists('examination_revisions');
        Schema::dropIfExists('examinations');
    }
};
