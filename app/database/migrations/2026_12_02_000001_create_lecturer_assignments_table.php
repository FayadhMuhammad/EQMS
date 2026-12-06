<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lecturer_assignments', function (Blueprint $table) {
            $table->id();
            $table->string('title', 120);
            $table->foreignId('lecturer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('course_id')->constrained('courses')->restrictOnDelete();
            $table->foreignId('examination_id')->nullable()->unique()->constrained('examinations')->nullOnDelete();
            $table->string('exam_type', 100);
            $table->text('instructions');
            $table->date('due_at')->nullable();
            $table->string('status', 40)->default('assigned');
            $table->timestamps();

            $table->index(['lecturer_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('lecturer_assignments');
    }
};
