<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('courses', 'department_id')) {
            Schema::table('courses', function (Blueprint $table): void {
                $table->foreignId('department_id')
                    ->nullable()
                    ->after('id')
                    ->constrained('departments')
                    ->onDelete('restrict');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('courses', 'department_id')) {
            Schema::table('courses', function (Blueprint $table): void {
                $table->dropConstrainedForeignId('department_id');
            });
        }
    }
};
