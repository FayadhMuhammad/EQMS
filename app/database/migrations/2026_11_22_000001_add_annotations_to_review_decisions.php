<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('review_decisions', function (Blueprint $table) {
            $table->json('annotations')->nullable()->after('feedback_comments');
        });
    }

    public function down(): void
    {
        Schema::table('review_decisions', function (Blueprint $table) {
            $table->dropColumn('annotations');
        });
    }
};
