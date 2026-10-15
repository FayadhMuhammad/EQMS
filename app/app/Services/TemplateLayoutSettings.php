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
        return [
            'page' => [
                'margins' => ['top' => 2.5, 'bottom' => 2.5, 'left' => 2.5, 'right' => 2.1],
                'font' => 'helvetica',
                'fontSize' => 12,
                'lineSpacing' => 1.1,
                'answerSpacePerMark' => 2.5,
                'logoHeightCm' => 2.2,
            ],
            'questions' => [
                'spaceBeforeQuestionMm' => 3,
                'spaceBeforePartMm' => 2,
                'minAnswerSpaceCm' => 2,
                'answerArea' => 'blank',
                'lineGapMm' => 8,
                'marksPosition' => 'below_right',
                'numberStyle' => 'dot',
                'partStyle' => 'paren',
                'keepTogether' => true,
            ],
            'header' => [
                'left' => [
                    ['field' => 'course_code', 'style' => ['bold' => false, 'italic' => true, 'underline' => false, 'size' => 'normal']],
                    ['field' => 'course_name', 'style' => ['bold' => false, 'italic' => true, 'underline' => false, 'size' => 'normal']],
                ],
                'center' => [],
                'right' => [],
            ],
            'footer' => [
                'left' => [],
                'center' => [
                    ['field' => 'page_number', 'style' => ['bold' => false, 'italic' => false, 'underline' => false, 'size' => 'normal']],
                ],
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
                'topBannerText' => '{course_code} CONFIDENTIAL',
                'titleLinesText' => ['{exam_type}', '{semester_name} {session} SESSION'],
                'infoTableRows' => [
                    ['label' => 'COURSE CODE/NAME', 'value' => '{course_code} / {course_name_upper}'],
                    ['label' => 'DATE', 'value' => '{exam_date}'],
                    ['label' => 'TIME', 'value' => '{exam_time}'],
                    ['label' => 'VENUE', 'value' => '{venue}'],
                ],
                'noticeText' => 'DO NOT OPEN THIS EXAMINATION PAPER UNTIL INSTRUCTED',
                'bottomBannerText' => 'CONFIDENTIAL',
                'candidateBlockFields' => [
                    'matricNo' => true,
                    'icNo' => true,
                    'lecturerName' => true,
                    'group' => true,
                    'tableNo' => true,
                ],
            ],
            'instructions' => [
                'This examination paper has **{question_count_words} ({question_count}) questions** in **{page_count_words} ({page_count}) printed pages** excluding the cover page.',
                'Answer **ALL** questions in the space provided.',
                'You are **NOT ALLOWED** to remove the examination paper from the examination hall.',
                'Candidates are subject to the **UUM ACADEMIC DISHONESTY REGULATION PROCEDURES.**',
            ],
        ];
    }

    public function normalize(array $settings): array
    {
        $defaults = $this->defaults();
        $merged = $this->mergeDefaults($defaults, $settings);
        $merged['header'] = $this->normalizeZones($settings['header'] ?? null, $defaults['header']);
        $merged['footer'] = $this->normalizeZones($settings['footer'] ?? null, $defaults['footer']);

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
