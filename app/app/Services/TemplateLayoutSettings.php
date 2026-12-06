<?php

namespace App\Services;

use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class TemplateLayoutSettings
{
    private const PLACEHOLDERS = [
        'course_code',
        'course_name',
        'course_name_upper',
        'exam_type',
        'semester_name',
        'session',
        'exam_date',
        'exam_time',
        'venue',
        'question_count',
        'question_count_words',
        'page_count',
        'page_count_words',
        'title',
    ];

    public function defaults(): array
    {
        $starter = app(TemplateStarter::class)->settings($this);
        $coverElements = collect($starter['cover']['elements'])->keyBy('id');
        $innerElements = collect($starter['inner']['elements'])->keyBy('id');
        $headerElement = $innerElements->get('inner-course-header');
        $footerElement = $innerElements->get('inner-page-number');
        $titleLines = preg_split('/\R/u', (string) $coverElements->get('cover-title')['content']) ?: [];
        $infoRows = [];
        foreach ($coverElements as $id => $element) {
            if (preg_match('/\Acover-info-(label|value)-(\d+)\z/', (string) $id, $match)) {
                $infoRows[(int) $match[2]][$match[1]] = $element['content'];
            }
        }
        ksort($infoRows);
        $headerFields = [];
        preg_match_all('/\{([^{}]+)\}/', (string) ($headerElement['content'] ?? ''), $headerMatches);
        foreach ($headerMatches[1] as $field) {
            if (in_array($field, ['course_code', 'course_name'], true)) {
                $headerFields[] = [
                    'field' => $field,
                    'style' => [
                        'bold' => (bool) ($headerElement['bold'] ?? false),
                        'italic' => (bool) ($headerElement['italic'] ?? false),
                        'underline' => (bool) ($headerElement['underline'] ?? false),
                        'size' => 'normal',
                    ],
                ];
            }
        }
        $instructions = preg_split('/\R/u', (string) $coverElements->get('cover-instructions')['content']) ?: [];
        $instructions = array_map(static fn (string $line): string => preg_replace('/^\s*\d+\.\s*/', '', $line) ?? $line, $instructions);
        $blockIds = ['topBanner', 'logo', 'titleLines', 'infoTable', 'instructions', 'candidateBlock', 'notice', 'bottomBanner'];

        return [
            'page' => $this->pageDefaults(),
            'questions' => $this->questionDefaults(),
            'header' => [
                'left' => $headerFields,
                'center' => [],
                'right' => [],
            ],
            'footer' => [
                'left' => [],
                'center' => [[
                    'field' => 'page_number',
                    'style' => [
                        'bold' => (bool) ($footerElement['bold'] ?? false),
                        'italic' => (bool) ($footerElement['italic'] ?? false),
                        'underline' => (bool) ($footerElement['underline'] ?? false),
                        'size' => 'normal',
                    ],
                ]],
                'right' => [],
            ],
            'cover' => [
                'topBanner' => true,
                'logo' => true,
                'titleLines' => true,
                'infoTable' => true,
                'instructions' => true,
                'candidateBlock' => true,
                'notice' => true,
                'bottomBanner' => true,
                'topBannerText' => $coverElements->get('cover-top-banner')['content'].'    CONFIDENTIAL',
                'titleLinesText' => $titleLines,
                'infoTableRows' => array_values(array_map(
                    static fn (array $row): array => ['label' => $row['label'] ?? '', 'value' => $row['value'] ?? ''],
                    $infoRows,
                )),
                'noticeText' => $coverElements->get('cover-notice')['content'],
                'bottomBannerText' => $coverElements->get('cover-bottom-banner')['content'],
                'candidateBlockFields' => [
                    'matricNo' => true,
                    'icNo' => true,
                    'lecturerName' => true,
                    'group' => true,
                    'tableNo' => true,
                ],
                'blocks' => array_map(static fn (string $id): array => ['id' => $id, 'enabled' => true], $blockIds),
            ],
            'instructions' => $instructions,
        ];
    }

    public function pageDefaults(): array
    {
        return [
            'margins' => ['top' => 2.5, 'bottom' => 2.5, 'left' => 2.1, 'right' => 2.1],
            'font' => 'helvetica',
            'fontSize' => 12,
            'lineSpacing' => 1.1,
            'answerSpacePerMark' => 2.5,
            'logoHeightCm' => 2.2,
        ];
    }

    public function questionDefaults(): array
    {
        return [
            'spaceBeforeQuestionMm' => 3,
            'spaceBeforePartMm' => 2,
            'questionNumberGapMm' => 1.5,
            'minAnswerSpaceCm' => 2,
            'answerArea' => 'blank',
            'lineGapMm' => 8,
            'marksPosition' => 'below_right',
            'numberStyle' => 'dot',
            'partStyle' => 'paren',
            'keepTogether' => true,
        ];
    }

    public function normalize(array $settings): array
    {
        $schema = $settings['schema'] ?? null;
        if ($schema === 3 || $schema === '3') {
            $normalized = app(CanvasSettingsValidator::class)->validate($settings, $this->canvasDefaults());
            $normalized = $this->normalizeStarterGeometry($normalized);

            return $this->canvasShape($normalized);
        }
        if ($schema !== null && ! in_array((string) $schema, ['1', '2'], true)) {
            throw ValidationException::withMessages([
                'layout_settings_json.schema' => ['The template settings schema is not supported.'],
            ]);
        }

        return $this->fromLegacy($settings);
    }

    private function normalizeStarterGeometry(array $settings): array
    {
        $settings = $this->normalizeLegacyCourseHeaderWidth($settings);
        $elementsById = [];
        foreach ($settings['cover']['elements'] ?? [] as $element) {
            if (is_array($element) && is_string($element['id'] ?? null)) {
                $elementsById[$element['id']] = $element;
            }
        }
        $frame = $elementsById['cover-frame'] ?? null;
        if (
            ! is_array($frame)
            || ! (
                $this->matchesGeometry($frame, ['x' => 20.8, 'y' => 33.5, 'w' => 173.8, 'h' => 235])
                || $this->matchesGeometry($frame, ['x' => 20.8, 'y' => 33.5, 'w' => 168.4, 'h' => 230])
            )
        ) {
            return $settings;
        }
        foreach ([61, 77.5, 107.5, 180, 233.5] as $index => $y) {
            $divider = $elementsById['cover-divider-'.($index + 1)] ?? null;
            $width = (float) ($divider['w'] ?? 0);
            if (
                ! is_array($divider)
                || ! $this->matchesGeometry($divider, ['x' => 20.8, 'y' => $y, 'h' => 1])
                || (abs($width - 173.8) > 0.001 && abs($width - 168.4) > 0.001)
            ) {
                return $settings;
            }
        }

        $starterLabelPositions = [
            'cover-top-banner' => ['from' => 25, 'to' => 23.5],
            'cover-top-confidential' => ['from' => 25, 'to' => 23.5],
            'cover-bottom-banner' => ['from' => 264, 'to' => 266],
        ];
        foreach ($starterLabelPositions as $id => $positions) {
            $element = $elementsById[$id] ?? null;
            $isDefaultPosition = is_array($element)
                && $this->matchesGeometry($element, ['y' => $positions['from']]);
            $isLegacyBottomBanner = $id === 'cover-bottom-banner'
                && is_array($element)
                && $this->matchesGeometry($element, ['y' => 280, 'h' => 10]);
            if (! $isDefaultPosition && ! $isLegacyBottomBanner) {
                continue;
            }
            $elementsById[$id]['y'] = $positions['to'];
        }
        $logo = $elementsById['cover-logo'] ?? null;
        $firstDivider = $elementsById['cover-divider-1'] ?? null;
        if (
            is_array($logo)
            && ($logo['type'] ?? null) === 'image'
            && $this->matchesGeometry($logo, ['x' => 88.5, 'y' => 40.5])
            && is_numeric($logo['w'] ?? null)
            && is_numeric($logo['h'] ?? null)
            && is_array($firstDivider)
            && is_numeric($firstDivider['y'] ?? null)
        ) {
            $logoWidth = (float) $logo['w'];
            $logoHeight = (float) $logo['h'];
            $frameX = (float) $frame['x'];
            $frameY = (float) $frame['y'];
            $frameWidth = (float) $frame['w'];
            $logoBandHeight = (float) $firstDivider['y'] - $frameY;
            if ($logoWidth <= $frameWidth && $logoHeight <= $logoBandHeight) {
                $elementsById['cover-logo'] = array_merge($logo, [
                    'x' => round($frameX + (($frameWidth - $logoWidth) / 2), 1),
                    'y' => round($frameY + (($logoBandHeight - $logoHeight) / 2), 1),
                ]);
            }
        }
        foreach ($settings['cover']['elements'] as &$element) {
            if (isset($elementsById[$element['id'] ?? ''])) {
                $element = $elementsById[$element['id']];
            }
        }
        unset($element);

        $margins = $settings['page']['margins'] ?? [];
        if (
            (float) ($margins['left'] ?? 0) !== 2.5
            || (float) ($margins['right'] ?? 0) !== 2.1
        ) {
            return $settings;
        }

        $settings['page']['margins']['left'] = 2.1;
        $updates = [
            'cover-frame' => ['w' => 168.4, 'h' => 230],
            'cover-title' => ['x' => 21, 'w' => 168],
            'cover-instructions' => ['w' => 160],
            'cover-notice' => ['x' => 21, 'w' => 168],
            'cover-bottom-banner' => ['x' => 21, 'w' => 168, 'h' => 8],
        ];
        foreach (range(1, 5) as $index) {
            $updates['cover-divider-'.$index] = ['x' => 20.8, 'w' => 168.4];
        }
        foreach ($settings['cover']['elements'] as &$element) {
            if (isset($updates[$element['id'] ?? ''])) {
                $element = array_merge($element, $updates[$element['id']]);
            }
        }
        unset($element);

        return $settings;
    }

    private function normalizeLegacyCourseHeaderWidth(array $settings): array
    {
        $elements = $settings['inner']['elements'] ?? [];
        if (! is_array($elements)) {
            return $settings;
        }

        foreach ($elements as $index => $element) {
            $content = is_array($element) ? ($element['content'] ?? null) : null;
            if (
                ! is_array($element)
                || ($element['id'] ?? null) !== 'legacy-header-left'
                || ($element['type'] ?? null) !== 'text'
                || ! is_string($content)
                || ! str_contains($content, '{course_code}')
                || ! str_contains($content, '{course_name}')
                || ! is_numeric($element['w'] ?? null)
                || (float) $element['w'] >= 70
                || ! is_numeric($element['x'] ?? null)
                || ! is_numeric($element['y'] ?? null)
            ) {
                continue;
            }

            $hasSameLineText = false;
            foreach ($elements as $otherIndex => $other) {
                if (
                    $otherIndex === $index
                    || ! is_array($other)
                    || ($other['type'] ?? null) !== 'text'
                    || ($other['hidden'] ?? false)
                    || ! is_numeric($other['y'] ?? null)
                ) {
                    continue;
                }
                if (abs((float) $other['y'] - (float) $element['y']) < 0.1) {
                    $hasSameLineText = true;
                    break;
                }
            }

            if ($hasSameLineText) {
                continue;
            }

            $rightMargin = (float) ($settings['page']['margins']['right'] ?? 2.1) * 10;
            $availableWidth = 210 - (float) $element['x'] - $rightMargin;
            $settings['inner']['elements'][$index]['w'] = round(min(160, $availableWidth), 1);
        }

        return $settings;
    }

    private function matchesGeometry(array $element, array $geometry): bool
    {
        foreach ($geometry as $key => $value) {
            if (! is_numeric($element[$key] ?? null) || abs((float) $element[$key] - $value) > 0.001) {
                return false;
            }
        }

        return true;
    }

    public function fromLegacy(array $settings): array
    {
        $normalized = $this->normalizeLegacy($settings);
        if (
            abs((float) $normalized['page']['margins']['left'] - 2.5) <= 0.001
            && abs((float) $normalized['page']['margins']['right'] - 2.1) <= 0.001
        ) {
            $normalized['page']['margins']['left'] = 2.1;
        }
        $starter = app(TemplateStarter::class)->settings($this);
        $starter['page'] = $normalized['page'];
        $starter['questions'] = $normalized['questions'];
        $starter['instructions'] = $normalized['instructions'];

        $coverText = $normalized['cover'];
        $elementGroups = [
            'cover-top-banner' => 'topBanner',
            'cover-top-confidential' => 'topBanner',
            'cover-logo' => 'logo',
            'cover-title' => 'titleLines',
            'cover-info-' => 'infoTable',
            'cover-instructions-' => 'instructions',
            'cover-matric-' => 'candidateBlock',
            'cover-ic-' => 'candidateBlock',
            'cover-lecturer-' => 'candidateBlock',
            'cover-group-' => 'candidateBlock',
            'cover-table-' => 'candidateBlock',
            'cover-notice' => 'notice',
            'cover-bottom-banner' => 'bottomBanner',
        ];
        $elements = [];
        foreach ($starter['cover']['elements'] as $element) {
            $id = (string) $element['id'];
            if ($id === 'cover-title') {
                $element['content'] = implode("\n", $coverText['titleLinesText']);
            } elseif ($id === 'cover-top-banner') {
                $element['content'] = preg_replace(
                    '/(\{course_code\})\s+CONFIDENTIAL\s*$/i',
                    '$1',
                    $coverText['topBannerText'],
                ) ?? $coverText['topBannerText'];
            } elseif (
                $id === 'cover-top-confidential'
                && ! preg_match('/\{course_code\}\s+CONFIDENTIAL\s*$/i', $coverText['topBannerText'])
            ) {
                continue;
            } elseif ($id === 'cover-notice') {
                $element['content'] = $coverText['noticeText'];
            } elseif ($id === 'cover-bottom-banner') {
                $element['content'] = $coverText['bottomBannerText'];
            } elseif (preg_match('/\Acover-info-(label|colon|value)-(\d+)\z/', $id, $match)) {
                $row = $coverText['infoTableRows'][(int) $match[2] - 1] ?? null;
                if ($row === null) {
                    continue;
                }
                if ($match[1] !== 'colon') {
                    $element['content'] = $row[$match[1]];
                }
            } elseif ($id === 'cover-instructions') {
                $element['content'] = implode("\n", array_map(
                    static fn (int $index, string $instruction): string => ($index + 1).'. '.$instruction,
                    array_keys($normalized['instructions']),
                    $normalized['instructions'],
                ));
            }

            $group = null;
            foreach ($elementGroups as $prefix => $toggle) {
                if ($id === $prefix || str_starts_with($id, $prefix)) {
                    $group = $toggle;
                    break;
                }
            }
            if ($group !== null && ! ($coverText[$group] ?? true)) {
                continue;
            }
            if ($group === 'candidateBlock') {
                $candidateToggle = match (true) {
                    str_starts_with($id, 'cover-matric-') => 'matricNo',
                    str_starts_with($id, 'cover-ic-') => 'icNo',
                    str_starts_with($id, 'cover-lecturer-') => 'lecturerName',
                    str_starts_with($id, 'cover-group-') => 'group',
                    str_starts_with($id, 'cover-table-') => 'tableNo',
                    default => null,
                };
                if ($candidateToggle !== null && ! ($coverText['candidateBlockFields'][$candidateToggle] ?? true)) {
                    continue;
                }
            }
            if ($id === 'cover-logo' && is_string($settings['logo_path'] ?? null)
                && preg_match('/\Atemplate-logos\/([a-f0-9-]{36})\.(?:png|jpg|jpeg)\z/i', $settings['logo_path'], $match)) {
                $element['assetId'] = $match[1];
            }
            $elements[] = $element;
        }
        $starter['cover']['elements'] = $elements;
        $starter['inner']['elements'] = $this->legacyInnerElements(
            $normalized['header'],
            $normalized['footer'],
            $normalized['page'],
        );

        if (is_string($settings['logo_path'] ?? null)
            && preg_match('/\Atemplate-logos\/[a-f0-9-]{36}\.(png|jpg|jpeg)\z/i', $settings['logo_path'])) {
            $starter['logo_path'] = $settings['logo_path'];
        }

        return $starter;
    }

    private function normalizeLegacy(array $settings): array
    {
        $settings = $this->normalizeBooleanStrings($settings);
        $defaults = $this->defaults();
        $coverInput = is_array($settings['cover'] ?? null) ? $settings['cover'] : [];
        $merged = $this->mergeDefaults($defaults, $settings);
        $merged['header'] = $this->normalizeZones($settings['header'] ?? null, $defaults['header']);
        $merged['footer'] = $this->normalizeZones($settings['footer'] ?? null, $defaults['footer']);
        $merged['cover']['blocks'] = $this->normalizeCoverBlocks(
            array_key_exists('blocks', $coverInput) ? $coverInput['blocks'] : null,
            $defaults['cover']['blocks'],
            $coverInput,
        );

        $validator = Validator::make($merged, [
            'page' => ['required', 'array'],
            'page.margins' => ['required', 'array'],
            'page.margins.top' => ['required', 'numeric', 'between:1,5'],
            'page.margins.bottom' => ['required', 'numeric', 'between:1,5'],
            'page.margins.left' => ['required', 'numeric', 'between:1,5'],
            'page.margins.right' => ['required', 'numeric', 'between:1,5'],
            'page.font' => ['required', 'in:helvetica,computer-modern,times,palatino'],
            'page.fontSize' => ['required', 'integer', 'in:10,11,12'],
            'page.lineSpacing' => ['required', 'numeric', 'in:1,1.1,1.2,1.5'],
            'page.answerSpacePerMark' => ['required', 'numeric', 'between:0,5'],
            'page.logoHeightCm' => ['required', 'numeric', 'between:1,4'],
            'questions' => ['required', 'array'],
            'questions.spaceBeforeQuestionMm' => ['required', 'numeric', 'between:0,30'],
            'questions.spaceBeforePartMm' => ['required', 'numeric', 'between:0,30'],
            'questions.questionNumberGapMm' => ['required', 'numeric', 'between:0,10'],
            'questions.minAnswerSpaceCm' => ['required', 'numeric', 'between:0,20'],
            'questions.answerArea' => ['required', 'in:blank,lines'],
            'questions.lineGapMm' => ['required', 'numeric', 'between:2,30'],
            'questions.marksPosition' => ['required', 'in:below_right,inline_right'],
            'questions.numberStyle' => ['required', 'in:dot,paren'],
            'questions.partStyle' => ['required', 'in:paren,wrapped'],
            'questions.keepTogether' => ['required', 'boolean'],
            'header' => ['required', 'array'],
            'footer' => ['required', 'array'],
            'cover' => ['required', 'array'],
            'cover.blocks' => ['required', 'array', 'min:1', 'max:8'],
            'cover.blocks.*.id' => ['required', 'in:topBanner,logo,titleLines,infoTable,instructions,candidateBlock,notice,bottomBanner'],
            'cover.blocks.*.enabled' => ['required', 'boolean'],
            'cover.topBannerText' => ['required', 'string', 'max:300'],
            'cover.titleLinesText' => ['required', 'array', 'max:8'],
            'cover.titleLinesText.*' => ['required', 'string', 'max:300'],
            'cover.infoTableRows' => ['required', 'array', 'max:8'],
            'cover.infoTableRows.*.label' => ['required', 'string', 'max:300'],
            'cover.infoTableRows.*.value' => ['required', 'string', 'max:300'],
            'cover.noticeText' => ['required', 'string', 'max:300'],
            'cover.bottomBannerText' => ['required', 'string', 'max:300'],
            'cover.candidateBlockFields' => ['required', 'array'],
            'cover.candidateBlockFields.matricNo' => ['required', 'boolean'],
            'cover.candidateBlockFields.icNo' => ['required', 'boolean'],
            'cover.candidateBlockFields.lecturerName' => ['required', 'boolean'],
            'cover.candidateBlockFields.group' => ['required', 'boolean'],
            'cover.candidateBlockFields.tableNo' => ['required', 'boolean'],
            'instructions' => ['required', 'array', 'max:8'],
            'instructions.*' => ['required', 'string', 'max:300'],
            'logo_path' => ['sometimes', 'string', 'regex:/\Atemplate-logos\/[a-f0-9-]{36}\.(png|jpg|jpeg)\z/i'],
        ]);

        foreach (['header', 'footer'] as $section) {
            foreach (['left', 'center', 'right'] as $zone) {
                $validator->sometimes("{$section}.{$zone}", ['array', 'max:4'], fn (): bool => true);
                $validator->sometimes(
                    "{$section}.{$zone}.*.field",
                    ['required', 'in:course_code,course_name,exam_date,exam_time,venue,session_year,exam_type,page_number'],
                    fn (): bool => true,
                );
                $validator->sometimes(
                    "{$section}.{$zone}.*.style",
                    ['required', 'array'],
                    fn (): bool => true,
                );
                foreach (['bold', 'italic', 'underline'] as $style) {
                    $validator->sometimes(
                        "{$section}.{$zone}.*.style.{$style}",
                        ['required', 'boolean'],
                        fn (): bool => true,
                    );
                }
                $validator->sometimes(
                    "{$section}.{$zone}.*.style.size",
                    ['required', 'in:small,normal,large'],
                    fn (): bool => true,
                );
            }
        }

        foreach (array_keys($defaults['cover']) as $key) {
            if (is_bool($defaults['cover'][$key])) {
                $validator->sometimes("cover.{$key}", ['required', 'boolean'], fn (): bool => true);
            }
        }

        try {
            $normalized = $validator->validate();
        } catch (ValidationException $exception) {
            $errors = [];
            foreach ($exception->errors() as $field => $messages) {
                $errors['layout_settings_json.'.$field] = $messages;
            }
            throw ValidationException::withMessages($errors);
        }
        $this->validatePlaceholders($normalized);

        return $normalized;
    }

    private function canvasDefaults(): array
    {
        return app(TemplateStarter::class)->settings($this);
    }

    private function canvasShape(array $settings): array
    {
        $shape = [
            'schema' => 3,
            'page' => $settings['page'],
            'questions' => $settings['questions'],
            'instructions' => $settings['instructions'] ?? [],
            'cover' => ['elements' => $settings['cover']['elements']],
            'inner' => ['elements' => $settings['inner']['elements']],
        ];
        if (is_string($settings['logo_path'] ?? null)
            && preg_match('/\Atemplate-logos\/[a-f0-9-]{36}\.(png|jpg|jpeg)\z/i', $settings['logo_path'])) {
            $shape['logo_path'] = $settings['logo_path'];
        }

        return $shape;
    }

    private function legacyInnerElements(array $header, array $footer, array $page): array
    {
        $elements = [];
        $starter = app(TemplateStarter::class)->settings($this);
        $headerBase = collect($starter['inner']['elements'])->firstWhere('id', 'inner-course-header');
        $footerBase = collect($starter['inner']['elements'])->firstWhere('id', 'inner-page-number');
        foreach (['left', 'center', 'right'] as $index => $zone) {
            $items = $header[$zone] ?? [];
            $converted = $this->legacyZoneItems(is_array($items) ? $items : []);
            if ($converted !== []) {
                [$content, $style] = $converted;
                [$x, $slotWidth] = $this->legacyZoneGeometry($headerBase, $index);
                $elements[] = $this->legacyTextElement(
                    "legacy-header-{$zone}",
                    $content,
                    $x,
                    max(0, min($headerBase['y'], ((float) $page['margins']['top'] * 10) - $headerBase['h'])),
                    $slotWidth,
                    $zone,
                    $style,
                    $headerBase,
                );
            }
        }
        foreach (['left', 'center', 'right'] as $index => $zone) {
            $items = $footer[$zone] ?? [];
            $converted = $this->legacyZoneItems(is_array($items) ? $items : []);
            if ($converted !== []) {
                [$content, $style] = $converted;
                [$x, $slotWidth] = $this->legacyZoneGeometry($footerBase, $index);
                $elements[] = $this->legacyTextElement(
                    "legacy-footer-{$zone}",
                    $content,
                    $x,
                    max($footerBase['y'], 297 - ((float) $page['margins']['bottom'] * 10)),
                    $slotWidth,
                    $zone,
                    $style,
                    $footerBase,
                );
            }
        }

        return $elements;
    }

    /**
     * @return array{float,float}
     */
    private function legacyZoneGeometry(array $element, int $index): array
    {
        $left = round((float) $element['x'] + ((float) $element['w'] * $index / 3), 1);
        $right = round((float) $element['x'] + ((float) $element['w'] * ($index + 1) / 3), 1);

        return [$left, $right - $left];
    }

    private function legacyZoneItems(array $items): array
    {
        $contents = [];
        $style = [];
        foreach ($items as $item) {
            if (! is_array($item) || ! isset($item['field'])) {
                continue;
            }
            $content = $this->legacyFieldPlaceholder((string) $item['field']);
            if ($content === null) {
                continue;
            }
            $contents[] = $content;
            $style = is_array($item['style'] ?? null) ? $item['style'] : $style;
        }

        return $contents === [] ? [] : [implode('  ', $contents), $style];
    }

    private function legacyFieldPlaceholder(string $field): ?string
    {
        return match ($field) {
            'course_code', 'course_name', 'exam_date', 'exam_time', 'venue', 'exam_type' => '{'.$field.'}',
            'session_year' => '{session}',
            'page_number' => '{page}',
            default => null,
        };
    }

    private function legacyTextElement(
        string $id,
        string $content,
        float $x,
        float $y,
        float $w,
        string $align,
        array $style,
        array $starterElement,
    ): array
    {
        $size = match ($style['size'] ?? 'normal') {
            'small' => max(6, (float) $starterElement['size'] - 1),
            'large' => (float) $starterElement['size'] + 1,
            default => (float) $starterElement['size'],
        };

        return [
            ...$starterElement,
            'id' => $id,
            'x' => $x,
            'y' => $y,
            'w' => $w,
            'content' => $content,
            'size' => $size,
            'bold' => (bool) ($style['bold'] ?? false),
            'italic' => (bool) ($style['italic'] ?? $starterElement['italic']),
            'underline' => (bool) ($style['underline'] ?? $starterElement['underline']),
            'align' => $align,
            'lineHeight' => $size * ((float) $starterElement['lineHeight'] / (float) $starterElement['size']),
        ];
    }

    private function normalizeBooleanStrings(array $values): array
    {
        foreach ($values as $key => $value) {
            if (is_array($value)) {
                $values[$key] = $this->normalizeBooleanStrings($value);
            } elseif ($value === 'true' || $value === 'false') {
                $values[$key] = $value === 'true';
            }
        }

        return $values;
    }

    private function normalizeZones(mixed $input, array $defaults): array
    {
        $zones = [];
        foreach (['left', 'center', 'right'] as $zone) {
            $items = is_array($input) ? ($input[$zone] ?? $defaults[$zone]) : ($input ?? $defaults[$zone]);
            if (! is_array($items)) {
                $zones[$zone] = $items;
                continue;
            }
            $zones[$zone] = array_map(static function (mixed $item): mixed {
                if (! is_array($item)) {
                    return $item;
                }
                $style = is_array($item['style'] ?? null) ? $item['style'] : [];

                return [
                    'field' => $item['field'] ?? null,
                    'style' => [
                        'bold' => $style['bold'] ?? false,
                        'italic' => $style['italic'] ?? false,
                        'underline' => $style['underline'] ?? false,
                        'size' => $style['size'] ?? 'normal',
                    ],
                ];
            }, $items);
        }

        return $zones;
    }

    private function validatePlaceholders(array $settings): void
    {
        $coverTexts = [
            $settings['cover']['topBannerText'],
            ...$settings['cover']['titleLinesText'],
            $settings['cover']['noticeText'],
            $settings['cover']['bottomBannerText'],
        ];
        foreach ($settings['cover']['infoTableRows'] as $row) {
            $coverTexts[] = $row['label'];
            $coverTexts[] = $row['value'];
        }

        $texts = array_merge($coverTexts, $settings['instructions']);

        foreach ($texts as $text) {
            preg_match_all('/\{([^{}]+)\}/', $text, $matches);
            foreach ($matches[1] as $placeholder) {
                if (! in_array($placeholder, self::PLACEHOLDERS, true)) {
                    throw ValidationException::withMessages([
                        'layout_settings_json' => ["Unknown placeholder {{$placeholder}}."],
                    ]);
                }
            }

        }
    }

    private function normalizeCoverBlocks(?array $input, array $defaults, array $legacyCover = []): array
    {
        $source = is_array($input) && $input !== [] ? $input : $defaults;
        $allowed = collect($defaults)->keyBy('id');

        return collect($source)
            ->filter(fn (mixed $block): bool => is_array($block) && isset($block['id']) && $allowed->has($block['id']))
            ->map(function (array $block) use ($allowed, $legacyCover): array {
                $default = $allowed->get($block['id']);

                return [
                    'id' => $block['id'],
                    'enabled' => (bool) ($block['enabled'] ?? ($legacyCover[$block['id']] ?? $default['enabled'])),
                ];
            })
            ->values()
            ->all();
    }

    private function mergeDefaults(array $defaults, array $settings): array
    {
        foreach ($settings as $key => $value) {
            if (is_array($value) && isset($defaults[$key]) && is_array($defaults[$key])
                && ! array_is_list($value) && ! array_is_list($defaults[$key])) {
                $defaults[$key] = $this->mergeDefaults($defaults[$key], $value);
            } else {
                $defaults[$key] = $value;
            }
        }

        return $defaults;
    }
}
