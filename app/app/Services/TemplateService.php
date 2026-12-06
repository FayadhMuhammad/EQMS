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
            TemplateDefinition::query()->orderBy('id')->lockForUpdate()->get();
            $makeCurrent = (bool) ($initialVersionData['is_approved'] ?? false)
                || ! TemplateVersion::query()->where('is_approved', true)->exists();
            if ($makeCurrent) {
                TemplateVersion::query()->update(['is_approved' => false]);
            }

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
                'is_approved' => $makeCurrent,
                'is_draft' => ! $makeCurrent,
                'created_at' => now(),
            ]);

            return $definition->fresh(['versions', 'creator']);
        });
    }

    public function saveDraftVersion(
        TemplateDefinition $definition,
        array $layoutSettings,
        int $createdBy,
        bool $activate = false,
        ?int $basedOnVersionId = null,
    ): TemplateVersion {
        return DB::transaction(function () use ($definition, $layoutSettings, $createdBy, $activate, $basedOnVersionId): TemplateVersion {
            TemplateDefinition::query()->orderBy('id')->lockForUpdate()->get();
            $lockedDefinition = TemplateDefinition::query()->whereKey($definition->id)->firstOrFail();
            $basedOnVersion = $basedOnVersionId === null
                ? null
                : $lockedDefinition->versions()->whereKey($basedOnVersionId)->lockForUpdate()->firstOrFail();
            $draft = $lockedDefinition->versions()
                ->where('is_draft', true)
                ->orderByDesc('version_number')
                ->lockForUpdate()
                ->first();
            $latestVersion = $lockedDefinition->versions()
                ->orderByDesc('version_number')
                ->lockForUpdate()
                ->first();

            if (
                $draft !== null
                && $latestVersion?->is($draft)
                && ! $draft->examinationRevisions()->exists()
                && ! $draft->renderRequests()->exists()
                && ($basedOnVersion === null || $basedOnVersion->is($draft))
            ) {
                $draft->forceFill([
                    'layout_settings_json' => $layoutSettings,
                    'created_by' => $createdBy,
                    'created_at' => now(),
                ])->save();
            } else {
                $lockedDefinition->versions()
                    ->where('is_draft', true)
                    ->update(['is_draft' => false]);
                $nextVersionNumber = ($lockedDefinition->versions()->max('version_number') ?? 0) + 1;
                $draft = TemplateVersion::create([
                    'template_definition_id' => $lockedDefinition->id,
                    'version_number' => $nextVersionNumber,
                    'layout_settings_json' => $layoutSettings,
                    'created_by' => $createdBy,
                    'is_approved' => false,
                    'is_draft' => true,
                    'created_at' => now(),
                ]);
            }

            if ($activate) {
                TemplateVersion::query()->where('is_approved', true)->update(['is_approved' => false]);
                $draft->forceFill([
                    'is_approved' => true,
                    'is_draft' => false,
                ])->save();
            }

            return $draft->fresh();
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
        return DB::transaction(function () use ($definition, $layoutSettings, $createdBy, $isApproved): TemplateVersion {
            TemplateDefinition::query()->orderBy('id')->lockForUpdate()->get();
            $nextVersionNumber = ($definition->versions()->max('version_number') ?? 0) + 1;
            if ($isApproved) {
                TemplateVersion::query()->update(['is_approved' => false]);
            }

            return TemplateVersion::create([
                'template_definition_id' => $definition->id,
                'version_number' => $nextVersionNumber,
                'layout_settings_json' => $layoutSettings,
                'created_by' => $createdBy,
                'is_approved' => $isApproved,
                'created_at' => now(),
            ]);
        });
    }

    /**
     * Retrieve the current version of a template definition.
     */
    public function getActiveVersion(TemplateDefinition $definition): ?TemplateVersion
    {
        return $definition->versions()
            ->where('is_approved', true)
            ->orderByDesc('version_number')
            ->first();
    }

    public function getMostUsedVersion(TemplateDefinition $definition): ?TemplateVersion
    {
        $version = $definition->versions()
            ->withCount(['renderRequests as completed_pdf_count' => fn ($query) => $query
                ->where('request_type', 'final_pdf')
                ->where('status', 'completed')
                ->whereHas('artifacts')])
            ->orderByDesc('completed_pdf_count')
            ->orderByDesc('is_approved')
            ->orderByDesc('version_number')
            ->first();

        return (int) ($version?->completed_pdf_count ?? 0) > 0
            ? $version
            : $this->getActiveVersion($definition);
    }

    public function getCurrentVersion(): ?TemplateVersion
    {
        return TemplateVersion::query()
            ->where('is_approved', true)
            ->orderByDesc('id')
            ->first();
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

    public function mapCanvasPreviewInput(array $settings, array $images): array
    {
        $questions = [];
        for ($number = 1; $number <= 6; $number++) {
            $questions[] = [
                'stem_html' => "Sample question {$number}. Explain your answer.",
                'marks' => 5,
            ];
        }

        return [
            'mode' => 'paper',
            'settings' => $settings,
            'paper' => [
                'course_code' => 'ABC 123',
                'course_name' => 'Sample Course',
                'exam_type' => 'FINAL EXAMINATION',
                'semester_name' => 'FIRST SEMESTER',
                'session' => '2025/2026',
                'exam_date' => '1 JANUARY 2026',
                'exam_time' => '9:00 AM - 12:00 PM',
                'venue' => 'EXAMINATION HALL',
                'title' => 'Sample Examination',
                'answer_in_space' => true,
            ],
            'sections' => [[
                'title' => 'SECTION A',
                'instruction' => 'Answer all questions.',
                'questions' => $questions,
            ]],
            'images' => $images,
        ];
    }
}
