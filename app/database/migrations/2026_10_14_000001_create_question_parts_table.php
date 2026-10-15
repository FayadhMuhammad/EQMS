<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('question_parts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('question_revision_id')->constrained('question_revisions')->cascadeOnDelete();
            $table->unsignedTinyInteger('sequence_order');
            $table->text('prompt_text');
            $table->decimal('marks', 5, 2);
            $table->text('suggested_answer')->nullable();
            $table->decimal('answer_space_cm', 5, 2)->nullable();
            $table->timestamps();

            $table->unique(['question_revision_id', 'sequence_order'], 'qp_revision_sequence_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('question_parts');
    }
};
