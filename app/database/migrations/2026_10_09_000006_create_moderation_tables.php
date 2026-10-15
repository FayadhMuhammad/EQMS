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
        Schema::create('review_cases', function (Blueprint $table) {
            $table->id();
            $table->string('case_type', 50);
            $table->foreignId('target_question_revision_id')->nullable()->constrained('question_revisions')->onDelete('cascade');
            $table->foreignId('target_examination_revision_id')->nullable()->constrained('examination_revisions')->onDelete('cascade');
            $table->string('status', 50)->default('pending');
            $table->timestamps();

            $table->index('status');
        });

        Schema::create('review_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('review_case_id')->constrained('review_cases')->onDelete('cascade');
            $table->foreignId('moderator_id')->constrained('users')->onDelete('restrict');
            $table->foreignId('assigned_by')->nullable()->constrained('users')->onDelete('set null');
            $table->string('status', 50)->default('active');
            $table->timestamps();
        });

        Schema::create('review_decisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('review_case_id')->constrained('review_cases')->onDelete('cascade');
            $table->foreignId('moderator_id')->constrained('users')->onDelete('restrict');
            $table->string('decision', 50);
            $table->text('feedback_comments')->nullable();
            $table->boolean('is_private_note')->default(false);
            $table->timestamp('created_at');
        });

        Schema::create('state_transitions', function (Blueprint $table) {
            $table->id();
            $table->string('target_type', 50);
            $table->unsignedBigInteger('target_id');
            $table->string('prior_state', 50)->nullable();
            $table->string('resulting_state', 50);
            $table->foreignId('actor_id')->nullable()->constrained('users')->onDelete('set null');
            $table->text('transition_reason')->nullable();
            $table->timestamp('created_at');

            $table->index(['target_type', 'target_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('state_transitions');
        Schema::dropIfExists('review_decisions');
        Schema::dropIfExists('review_assignments');
        Schema::dropIfExists('review_cases');
    }
};
