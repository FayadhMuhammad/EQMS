<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('question_revisions', function (Blueprint $table): void {
            $table->string('section', 50)->nullable();
            $table->string('question_number', 50)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('question_revisions', function (Blueprint $table): void {
            $table->dropColumn(['section', 'question_number']);
        });
    }
};
