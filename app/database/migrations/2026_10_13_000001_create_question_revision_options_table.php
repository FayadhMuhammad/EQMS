<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('question_revision_options', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('question_revision_id')->constrained('question_revisions')->cascadeOnDelete();
            $table->unsignedSmallInteger('sequence_order');
            $table->text('option_text');
            $table->boolean('is_correct')->default(false);
            $table->timestamps();

            $table->unique(['question_revision_id', 'sequence_order'], 'qro_revision_sequence_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('question_revision_options');
    }
};
