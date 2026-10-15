<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('examinations', function (Blueprint $table) {
            $table->date('examination_date')->nullable();
            $table->time('examination_time')->nullable();
            $table->string('venue', 255)->nullable();
        });

        Schema::table('examination_revisions', function (Blueprint $table) {
            $table->longText('paper_html')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('examination_revisions', function (Blueprint $table) {
            $table->dropColumn('paper_html');
        });

        Schema::table('examinations', function (Blueprint $table) {
            $table->dropColumn(['examination_date', 'examination_time', 'venue']);
        });
    }
};