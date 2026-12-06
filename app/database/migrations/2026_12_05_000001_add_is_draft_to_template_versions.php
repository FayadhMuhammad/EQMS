<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('template_versions', function (Blueprint $table): void {
            $table->boolean('is_draft')->default(false);
            $table->index(['template_definition_id', 'is_draft']);
        });
    }

    public function down(): void
    {
        Schema::table('template_versions', function (Blueprint $table): void {
            $table->dropIndex(['template_definition_id', 'is_draft']);
            $table->dropColumn('is_draft');
        });
    }
};
