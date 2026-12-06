<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (! DB::table('template_versions')->exists()) {
            return;
        }

        $currentVersion = DB::table('template_versions')
            ->where('is_approved', true)
            ->orderByDesc('id')
            ->first();

        if (! $currentVersion) {
            $defaultTemplateId = DB::table('template_definitions')
                ->where('code', 'UUM-EXAM')
                ->value('id');
            $currentVersion = DB::table('template_versions')
                ->when($defaultTemplateId, fn ($query) => $query->where('template_definition_id', $defaultTemplateId))
                ->orderByDesc('version_number')
                ->first()
                ?? DB::table('template_versions')->orderBy('id')->first();
        }

        DB::transaction(function () use ($currentVersion): void {
            DB::table('template_versions')->update(['is_approved' => false]);
            DB::table('template_versions')
                ->where('id', $currentVersion->id)
                ->update(['is_approved' => true]);
        });
    }

    public function down(): void
    {
        // The previous per-template active state cannot be reconstructed safely.
    }
};
