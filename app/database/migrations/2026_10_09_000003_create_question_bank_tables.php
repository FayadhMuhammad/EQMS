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
        Schema::create('questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('course_id')->constrained('courses')->onDelete('restrict');
            $table->foreignId('author_id')->constrained('users')->onDelete('restrict');
            $table->string('status', 50)->default('draft');
            $table->unsignedBigInteger('current_revision_id')->nullable();
            $table->timestamps();

            $table->index(['course_id', 'status']);
            $table->index('author_id');
        });

        Schema::create('question_types', function (Blueprint $table) {
            $table->id();
            $table->string('code', 50)->unique();
            $table->string('name', 100);
            $table->text('description')->nullable();
            $table->timestamps();
        });

        Schema::create('question_revisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('question_id')->constrained('questions')->onDelete('cascade');
            $table->unsignedInteger('revision_number');
            $table->foreignId('question_type_id')->nullable()->constrained('question_types')->onDelete('restrict');
            $table->text('prompt_text');
            $table->text('suggested_answer')->nullable();
            $table->text('marking_scheme')->nullable();
            $table->decimal('default_marks', 5, 2)->default(0.00);
            $table->string('difficulty_level', 50)->nullable();
            $table->foreignId('created_by')->constrained('users')->onDelete('restrict');
            $table->text('change_reason')->nullable();
            $table->timestamp('created_at');

            $table->unique(['question_id', 'revision_number']);
            $table->index(['question_id', 'revision_number']);
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->foreign('current_revision_id')->references('id')->on('question_revisions')->onDelete('set null');
        });

        Schema::create('question_revision_clos', function (Blueprint $table) {
            $table->foreignId('question_revision_id')->constrained('question_revisions')->onDelete('cascade');
            $table->foreignId('clo_id')->constrained('clos')->onDelete('restrict');

            $table->primary(['question_revision_id', 'clo_id']);
        });

        Schema::create('question_revision_topics', function (Blueprint $table) {
            $table->foreignId('question_revision_id')->constrained('question_revisions')->onDelete('cascade');
            $table->foreignId('topic_id')->constrained('topics')->onDelete('restrict');

            $table->primary(['question_revision_id', 'topic_id']);
        });

        Schema::create('question_participations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('question_id')->constrained('questions')->onDelete('cascade');
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
            $table->string('participation_role', 50)->default('contributor');
            $table->timestamp('created_at')->nullable();

            $table->unique(['question_id', 'user_id', 'participation_role'], 'qp_question_user_role_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('question_participations');
        Schema::dropIfExists('question_revision_topics');
        Schema::dropIfExists('question_revision_clos');

        Schema::table('questions', function (Blueprint $table) {
            $table->dropForeign(['current_revision_id']);
        });

        Schema::dropIfExists('question_revisions');
        Schema::dropIfExists('question_types');
        Schema::dropIfExists('questions');
    }
};
