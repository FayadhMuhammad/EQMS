<?php

namespace App\Services;

use App\Models\TemplateDefinition;
use App\Models\TemplateVersion;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class TemplateService
{
    /**
     * Create a template definition with its initial version in a transaction.
     */
    public function createTemplateDefinition(array $definitionData, array $initialVersionData): TemplateDefinition
    {
        if (empty($definitionData['code']) || empty($definitionData['name']) || empty($definitionData['created_by'])) {
            throw new InvalidArgumentException('A template definition requires code, name, and created_by.');
        }

        if (!isset($initialVersionData['layout_settings_json']) || !is_array($initialVersionData['layout_settings_json'])) {
            throw new InvalidArgumentException('An initial version requires layout_settings_json as an array.');
        }

        return DB::transaction(function () use ($definitionData, $initialVersionData) {
            $definition = TemplateDefinition::create([
                'code' => $definitionData['code'],
                'name' => $definitionData['name'],
                'description' => $definitionData['description'] ?? null,
                'institution_id' => $definitionData['institution_id'] ?? null,
                'department_id' => $definitionData['department_id'] ?? null,
                'created_by' => $definitionData['created_by'],
            ]);

            TemplateVersion::create([
                'template_definition_id' => $definition->id,
                'version_number' => 1,
                'layout_settings_json' => $initialVersionData['layout_settings_json'],
                'created_by' => $initialVersionData['created_by'] ?? $definition->created_by,
                'is_approved' => $initialVersionData['is_approved'] ?? false,
                'created_at' => now(),
            ]);

            return $definition->fresh(['versions', 'creator']);
        });
    }

    /**
     * Create a new immutable version for an existing template definition.
     */
    public function createTemplateVersion(
        TemplateDefinition $definition,
        array $layoutSettings,
        int $createdBy,
        bool $isApproved = false
    ): TemplateVersion {
        $nextVersionNumber = ($definition->versions()->max('version_number') ?? 0) + 1;

        return TemplateVersion::create([
            'template_definition_id' => $definition->id,
            'version_number' => $nextVersionNumber,
            'layout_settings_json' => $layoutSettings,
            'created_by' => $createdBy,
            'is_approved' => $isApproved,
            'created_at' => now(),
        ]);
    }

    /**
     * Retrieve the active or latest approved version of a template definition.
     */
    public function getActiveVersion(TemplateDefinition $definition): ?TemplateVersion
    {
        return $definition->versions()
            ->where('is_approved', true)
            ->orderByDesc('version_number')
            ->first() ?? $definition->versions()->orderByDesc('version_number')->first();
    }

    /**
     * Map the application settings and document data to PaperTexBuilder's single input shape.
     */
    public function mapToPaperTexInput(
        array $settings,
        array $course,
        array $paper,
        array $sections,
        ?string $logoFilename,
    ): array {
        return [
            'settings' => $settings,
            'course' => $course,
            'paper' => $paper,
            'sections' => $sections,
            'logoFilename' => $logoFilename,
        ];
    }
}
