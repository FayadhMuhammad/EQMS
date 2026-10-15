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
        Schema::create('template_definitions', function (Blueprint $table) {
            $table->id();
            $table->string('code', 50)->unique();
            $table->string('name', 255);
            $table->text('description')->nullable();
            $table->foreignId('institution_id')->nullable()->constrained('institutions')->onDelete('restrict');
            $table->foreignId('department_id')->nullable()->constrained('departments')->onDelete('restrict');
            $table->foreignId('created_by')->constrained('users')->onDelete('restrict');
            $table->timestamps();
        });

        Schema::create('template_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('template_definition_id')->constrained('template_definitions')->onDelete('cascade');
            $table->unsignedInteger('version_number');
            $table->json('layout_settings_json');
            $table->foreignId('created_by')->constrained('users')->onDelete('restrict');
            $table->boolean('is_approved')->default(false);
            $table->timestamp('created_at');

            $table->unique(['template_definition_id', 'version_number']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('template_versions');
        Schema::dropIfExists('template_definitions');
    }
};
