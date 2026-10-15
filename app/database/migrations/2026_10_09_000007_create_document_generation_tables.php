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
        Schema::create('render_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('examination_revision_id')->constrained('examination_revisions')->onDelete('restrict');
            $table->foreignId('template_version_id')->constrained('template_versions')->onDelete('restrict');
            $table->foreignId('requested_by')->constrained('users')->onDelete('restrict');
            $table->string('request_type', 50)->default('preview');
            $table->string('status', 50)->default('queued');
            $table->string('engine_reference', 100)->nullable();
            $table->text('error_diagnostics')->nullable();
            $table->timestamps();
        });

        Schema::create('generated_artifacts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('render_request_id')->constrained('render_requests')->onDelete('cascade');
            $table->string('file_path', 512);
            $table->string('disk', 50)->default('local');
            $table->string('mime_type', 100)->default('application/pdf');
            $table->unsignedBigInteger('file_size_bytes')->nullable();
            $table->string('sha256_checksum', 64)->nullable();
            $table->string('confidentiality_classification', 50)->default('confidential');
            $table->timestamp('created_at');

            $table->index('sha256_checksum');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('generated_artifacts');
        Schema::dropIfExists('render_requests');
    }
};
