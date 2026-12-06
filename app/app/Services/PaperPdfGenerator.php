<?php

namespace App\Services;

use App\Models\Examination;
use App\Models\ExaminationRevision;
use App\Models\TemplateDefinition;
use App\Models\TemplateVersion;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class PaperPdfGenerator
{
    public function __construct(
        private readonly PaperTexBuilder $texBuilder,
        private readonly LatexCompilerService $compiler,
        private readonly TemplateService $templates,
        private readonly TemplateLayoutSettings $layoutSettings,
        private readonly PaperQuestionMetrics $metrics,
        private readonly HtmlToLatexService $htmlToLatex,
    ) {}

    /**
     * Compile and privately store the latest saved examination revision.
     *
     * @return array{disk:string,path:string,size:int,sha256:string,revision_id:int,template_version_id:int}
     */
    public function generate(Examination $exam, string $mode = 'question'): array
    {
        if ($mode !== 'question') {
            throw new RuntimeException('Only question-paper PDF generation is currently available.');
        }

        $exam->loadMissing('course');
        $revisionQuery = $exam->revisions()->with([
            'sections' => function ($query): void {
                $query->orderBy('sequence_order');
            },
            'sections.questionSelections' => function ($query): void {
                $query->orderBy('sequence_order');
            },
            'sections.questionSelections.questionRevision',
        ]);
        if (Schema::hasTable('question_revision_options')) {
            $revisionQuery->with('sections.questionSelections.questionRevision.options');
        }
        $revision = $revisionQuery->orderByDesc('revision_number')->first();

        if (! $revision instanceof ExaminationRevision) {
            throw new RuntimeException('The examination has no saved revision to generate.');
        }

        $templateVersion = $this->templateVersionFor($revision);
        $savedSettings = is_array($templateVersion->layout_settings_json) ? $templateVersion->layout_settings_json : [];
        $settings = $this->layoutSettings->normalize($savedSettings);
        $settings['logo_path'] = $savedSettings['logo_path'] ?? null;
        $logoPath = $this->logoPath($settings);
        $logoFilename = $logoPath === null
            ? null
            : 'template-logo.'.strtolower(pathinfo($logoPath, PATHINFO_EXTENSION));
        $assets = ['components.tex' => resource_path('latex/components.tex')];
        if ($logoPath !== null) {
            $assets[$logoFilename] = $logoPath;
        }

        $courseColumns = [
            'code' => Schema::hasColumn('courses', 'code') ? 'code' : 'course_code',
            'title' => Schema::hasColumn('courses', 'title') ? 'title' : 'course_name',
        ];
        $course = [
            'code' => (string) $exam->course?->getAttribute($courseColumns['code']),
            'name' => (string) $exam->course?->getAttribute($courseColumns['title']),
        ];
        $meta = is_array($revision->paper_meta) ? $revision->paper_meta : [];
        $sections = $this->sectionsFor($revision);
        $questionCount = $revision->sections->sum(
            fn ($section): int => $section->questionSelections->count(),
        );
        $paper = [
            'title' => (string) $exam->title,
            'examType' => (string) ($meta['exam_type'] ?? $exam->title),
            'semesterName' => $this->semesterDisplayName((string) ($meta['semester_name'] ?? '')),
            'session' => (string) ($meta['session'] ?? $exam->examination_session_label ?? ''),
            'examDate' => $this->formatExamDate($exam->getRawOriginal('examination_date')),
            'examTime' => $this->formatExamTime(
                $exam->examination_time,
                $revision->duration_minutes,
            ),
            'venue' => (string) ($exam->venue ?? ''),
            'answerInSpace' => (bool) ($meta['answer_in_space'] ?? true),
            'questionCount' => $questionCount,
        ];
        $canvasTemplate = ($settings['schema'] ?? null) === 3;
        if ($canvasTemplate) {
            $input = [
                'mode' => 'paper',
                'settings' => $settings,
                'paper' => [
                    'course_code' => $course['code'],
                    'course_name' => $course['name'],
                    'exam_type' => $paper['examType'],
                    'semester_name' => $paper['semesterName'],
                    'session' => $paper['session'],
                    'exam_date' => $paper['examDate'],
                    'exam_time' => $paper['examTime'],
                    'venue' => $paper['venue'],
                    'answer_in_space' => $paper['answerInSpace'],
                    'title' => $paper['title'],
                ],
                'sections' => $sections,
                'images' => $this->canvasImages($settings),
            ];
            $assets = $this->texBuilder->assets($input);
        } else {
            $input = $this->templates->mapToPaperTexInput(
                $settings,
                $course,
                $paper,
                $sections,
                $logoFilename,
            );
            $assets = ['components.tex' => resource_path('latex/components.tex')];
            if ($logoPath !== null) {
                $assets[$logoFilename] = $logoPath;
            }
        }

        try {
            $pdf = $this->compiler->compile(
                fn (?int $bodyPages): string => $this->texBuilder->build($input, $bodyPages),
                $assets,
            );
        } catch (\Throwable $exception) {
            throw new PaperPdfGenerationException(
                'Unable to generate the examination PDF: '.$exception->getMessage(),
                previous: $exception,
            );
        }

        $relativePath = 'papers/'.$exam->id.'/'.Str::uuid().'.pdf';
        $disk = Storage::disk('local');
        $disk->makeDirectory(dirname($relativePath));
        if (! $disk->put($relativePath, $pdf)) {
            throw new PaperPdfGenerationException('The generated PDF could not be saved to private storage.');
        }

        $absolutePath = $disk->path($relativePath);
        $checksum = hash_file('sha256', $absolutePath);
        if ($checksum === false) {
            $disk->delete($relativePath);
            throw new PaperPdfGenerationException('The generated PDF checksum could not be calculated.');
        }

        return [
            'disk' => 'local',
            'path' => $relativePath,
            'size' => File::size($absolutePath),
            'sha256' => $checksum,
            'revision_id' => $revision->id,
            'template_version_id' => $templateVersion->id,
        ];
    }

    private function templateVersionFor(ExaminationRevision $revision): TemplateVersion
    {
        $meta = is_array($revision->paper_meta) ? $revision->paper_meta : [];
        $definitionId = $meta['template_definition_id'] ?? null;

        if ($definitionId !== null) {
            $definition = TemplateDefinition::query()->find($definitionId);
            if (! $definition) {
                throw new PaperPdfGenerationException('The selected examination template no longer exists.');
            }

            $version = $this->templates->getActiveVersion($definition);
            $version ??= $this->latestRenderedVersion($revision, (int) $definition->id);
            $pinnedVersionId = isset($meta['template_version_id']) ? (int) $meta['template_version_id'] : 0;
            $version ??= $pinnedVersionId > 0
                ? TemplateVersion::query()
                    ->whereKey($pinnedVersionId)
                    ->where('template_definition_id', $definition->id)
                    ->first()
                : null;
            $version ??= $this->templates->getMostUsedVersion($definition);
            if (! $version) {
                throw new PaperPdfGenerationException('The selected examination template has no saved version.');
            }

            return $version;
        }

        if ($revision->template_version_id !== null) {
            $version = TemplateVersion::query()->find($revision->template_version_id);
            if ($version) {
                return $version;
            }
        }

        $version = $this->templates->getCurrentVersion();
        if (! $version) {
            throw new PaperPdfGenerationException('No current examination template has been configured by an administrator.');
        }

        return $version;
    }

    private function latestRenderedVersion(ExaminationRevision $revision, int $definitionId): ?TemplateVersion
    {
        $versionId = $revision->renderRequests()
            ->where('status', 'completed')
            ->where('request_type', 'final_pdf')
            ->whereHas('artifacts')
            ->latest('id')
            ->value('template_version_id');

        return $versionId
            ? TemplateVersion::query()
                ->whereKey($versionId)
                ->where('template_definition_id', $definitionId)
                ->first()
            : null;
    }

    private function semesterDisplayName(string $semesterName): string
    {
        $normalized = strtoupper(trim($semesterName));
        if (
            preg_match('/\AA\d{2}1\z/', $normalized) === 1
            || preg_match('/\ASEMESTER\s*1\b/', $normalized) === 1
            || str_contains($normalized, 'FIRST SEMESTER')
        ) {
            return 'FIRST SEMESTER';
        }
        if (
            preg_match('/\AA\d{2}2\z/', $normalized) === 1
            || preg_match('/\ASEMESTER\s*2\b/', $normalized) === 1
            || str_contains($normalized, 'SECOND SEMESTER')
        ) {
            return 'SECOND SEMESTER';
        }

        return trim($semesterName);
    }

    private function logoPath(array $settings): ?string
    {
        $path = $settings['logo_path'] ?? null;
        if ($path === null) {
            $fallback = storage_path('app/templates/uum_logo.png');

            return File::isFile($fallback) ? $fallback : null;
        }
        if (! is_string($path) || ! preg_match('/\Atemplate-logos\/[a-f0-9-]{36}\.(png|jpg|jpeg)\z/i', $path)) {
            throw new PaperPdfGenerationException('The selected template contains an invalid logo path.');
        }

        if (! Storage::disk('local')->exists($path)) {
            throw new PaperPdfGenerationException('The logo saved with the selected template is missing.');
        }

        return Storage::disk('local')->path($path);
    }

    /**
     * @return array<string,array{path:string,ext:string}>
     */
    private function canvasImages(array $settings): array
    {
        $images = [];
        foreach (['cover', 'inner'] as $canvas) {
            foreach ($settings[$canvas]['elements'] ?? [] as $element) {
                if (($element['type'] ?? null) !== 'image' || ! is_string($element['assetId'] ?? null)) {
                    continue;
                }

                $assetId = $element['assetId'];
                if (isset($images[$assetId])) {
                    continue;
                }

                $path = $this->canvasAssetPath($assetId, $settings);
                if ($path === null) {
                    throw new PaperPdfGenerationException("Template image asset {$assetId} is missing.");
                }
                $images[$assetId] = [
                    'path' => $path,
                    'ext' => strtolower(pathinfo($path, PATHINFO_EXTENSION)),
                ];
            }
        }

        return $images;
    }

    private function canvasAssetPath(string $assetId, array $settings): ?string
    {
        if ($assetId === 'uum-logo') {
            $path = storage_path('app/templates/uum_logo.png');

            return File::isFile($path) ? $path : null;
        }
        if (! preg_match('/\A[a-f0-9-]{36}\z/i', $assetId)) {
            return null;
        }

        $logoPath = $settings['logo_path'] ?? null;
        if (is_string($logoPath)
            && preg_match('/\Atemplate-logos\/[a-f0-9-]{36}\.(png|jpg|jpeg)\z/i', $logoPath)
            && pathinfo($logoPath, PATHINFO_FILENAME) === $assetId
            && Storage::disk('local')->exists($logoPath)) {
            return Storage::disk('local')->path($logoPath);
        }

        foreach (['png', 'jpg', 'jpeg'] as $extension) {
            $path = "template-logos/{$assetId}.{$extension}";
            if (Storage::disk('local')->exists($path)) {
                return Storage::disk('local')->path($path);
            }
        }

        return null;
    }

    private function sectionsFor(ExaminationRevision $revision): array
    {
        if (empty($revision->paper_meta) && trim((string) $revision->paper_html) !== '') {
            $legacyHtml = app(PaperHtmlSanitizer::class)->sanitize($revision->paper_html);

            return [[
                'title' => 'Examination Questions',
                'instructions' => (string) ($revision->instructions_text ?? ''),
                'instruction' => (string) ($revision->instructions_text ?? ''),
                'questions' => [[
                    'number' => 1,
                    'stemLatex' => $this->htmlToLatex->convert($legacyHtml),
                    'stem_html' => $legacyHtml,
                    'marks' => (float) $revision->total_marks,
                    'parts' => [],
                ]],
            ]];
        }

        $sections = $revision->sections;
        $questionPartTableExists = Schema::hasTable('question_parts');
        $questionNumber = 0;
        $result = [];

        foreach ($sections as $section) {
            $questions = [];
            foreach ($section->questionSelections as $selection) {
                $questionRevision = $selection->questionRevision;
                if ($questionRevision === null) {
                    throw new PaperPdfGenerationException('A selected question revision is missing.');
                }

                $questionNumber++;
                $metrics = $this->metrics->calculate($questionRevision);
                $parts = $questionPartTableExists ? $metrics['parts'] : [];
                $questionOptions = $questionRevision->relationLoaded('options')
                    ? $questionRevision->options
                    : collect();
                $choices = $questionOptions
                        ->map(fn ($option): string => $this->htmlToLatex->convert($option->option_text))
                        ->all();
                $questions[] = [
                    'number' => $questionNumber,
                    'stemLatex' => $this->htmlToLatex->convert($questionRevision->prompt_text),
                    'stem_html' => $questionRevision->prompt_text,
                    'marks' => $metrics['marks'],
                    'answerSpaceCm' => $choices === [] ? $metrics['answerSpaceCm'] : 0,
                    'choices' => $choices,
                    'choices_html' => $questionOptions->pluck('option_text')->all(),
                    'parts' => array_map(
                        fn (array $part, int $index): array => [
                            'label' => $this->partLabel($index),
                            'stemLatex' => $this->htmlToLatex->convert($part['promptText']),
                            'html' => $part['promptText'],
                            'marks' => $part['marks'],
                            'answerSpaceCm' => $part['answerSpaceCm'],
                            'space_cm' => $part['answerSpaceCm'],
                        ],
                        $parts,
                        array_keys($parts),
                    ),
                ];
            }

            $result[] = [
                'title' => (string) ($section->title ?? ''),
                'instructions' => (string) ($section->instructions ?? ''),
                'instruction' => (string) ($section->instructions ?? ''),
                'questions' => $questions,
            ];
        }

        if ($result === []) {
            throw new PaperPdfGenerationException('Add at least one question before generating the PDF.');
        }
        foreach ($result as $index => $section) {
            if ($section['questions'] === []) {
                $sectionTitle = trim($section['title']) !== '' ? $section['title'] : 'Section '.($index + 1);
                throw new PaperPdfGenerationException('Add a question to "'.$sectionTitle.'" before generating the PDF.');
            }
        }

        return $result;
    }

    private function partLabel(int $index): string
    {
        $label = '';
        do {
            $label = chr(97 + ($index % 26)).$label;
            $index = intdiv($index, 26) - 1;
        } while ($index >= 0);

        return $label;
    }

    private function formatExamDate(?string $date): string
    {
        if (! is_string($date) || trim($date) === '') {
            return 'To be announced';
        }

        try {
            return mb_strtoupper(Carbon::parse($date)->format('d F Y'));
        } catch (\Throwable $exception) {
            throw new PaperPdfGenerationException('The saved examination date could not be formatted.', previous: $exception);
        }
    }

    private function formatExamTime(mixed $startTime, ?int $durationMinutes): string
    {
        if (! is_string($startTime) || trim($startTime) === '' || $durationMinutes === null) {
            return 'To be announced';
        }

        try {
            $start = Carbon::createFromFormat('H:i:s', strlen($startTime) === 5 ? $startTime.':00' : $startTime);
            if ($start === false) {
                throw new PaperPdfGenerationException('The saved examination start time is invalid.');
            }
            $end = $start->copy()->addMinutes($durationMinutes);
            if ($durationMinutes < 60) {
                $durationLabel = $durationMinutes.' MINUTES';
            } elseif ($durationMinutes % 60 === 0) {
                $durationLabel = intdiv($durationMinutes, 60).' HOURS';
            } else {
                $hours = intdiv($durationMinutes, 60);
                $minutes = $durationMinutes % 60;
                $divisor = $this->greatestCommonDivisor($minutes, 60);
                $fraction = ($minutes / $divisor).'/'.(60 / $divisor);
                $durationLabel = trim(($hours > 0 ? $hours.' ' : '').$fraction).' HOURS';
            }

            return $this->formatClock($start).' - '.$this->formatClock($end).' ('.$durationLabel.')';
        } catch (PaperPdfGenerationException $exception) {
            throw $exception;
        } catch (\Throwable $exception) {
            throw new PaperPdfGenerationException('The saved examination time could not be formatted.', previous: $exception);
        }
    }

    private function formatClock(Carbon $time): string
    {
        $hour = (int) $time->format('G');
        $minute = (int) $time->format('i');
        $period = $hour < 12 ? 'A.M.' : 'P.M.';
        $hour = $hour % 12 ?: 12;

        return $hour.'.'.str_pad((string) $minute, 2, '0', STR_PAD_LEFT).' '.$period;
    }

    private function greatestCommonDivisor(int $first, int $second): int
    {
        while ($second !== 0) {
            [$first, $second] = [$second, $first % $second];
        }

        return $first;
    }
}
