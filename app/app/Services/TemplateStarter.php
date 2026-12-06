<?php

namespace App\Services;

class TemplateStarter
{
    public function settings(TemplateLayoutSettings $layoutSettings, string $logoAssetId = 'uum-logo'): array
    {
        return [
            'schema' => 3,
            'page' => $layoutSettings->pageDefaults(),
            'questions' => $layoutSettings->questionDefaults(),
            'instructions' => [],
            'cover' => [
                'elements' => $this->coverElements($logoAssetId),
            ],
            'inner' => [
                'elements' => [
                    $this->text('inner-course-header', '{course_code} {course_name}', 25, 14, 160, 6, 9, [
                        'italic' => true,
                    ]),
                    $this->text('inner-page-number', '{page}', 25, 283, 160, 6, 10, [
                        'align' => 'center',
                    ]),
                ],
            ],
        ];
    }

    private function coverElements(string $logoAssetId): array
    {
        $elements = [
            $this->text('cover-top-banner', '{course_code}', 21, 23.5, 45, 8, 16, [
                'bold' => true,
                'font' => 'helvetica',
            ]),
            $this->text('cover-top-confidential', 'CONFIDENTIAL', 70, 23.5, 70, 8, 18, [
                'bold' => true,
                'font' => 'helvetica',
                'align' => 'center',
            ]),
            $this->rect('cover-frame', 20.8, 33.5, 168.4, 230, 0.8, null),
            [
                'id' => 'cover-logo',
                'type' => 'image',
                'x' => 88.5,
                'y' => 40.5,
                'w' => 33,
                'h' => 13.5,
                'locked' => false,
                'hidden' => false,
                'assetId' => $logoAssetId,
            ],
        ];

        foreach ([61, 77.5, 107.5, 180, 233.5] as $index => $y) {
            $elements[] = $this->line('cover-divider-'.($index + 1), 20.8, $y, 168.4, 1);
        }

        $elements[] = $this->text('cover-title', "{exam_type}\n{semester_name} {session} SESSION", 21, 63, 168, 14, 14, [
            'bold' => true,
            'align' => 'center',
            'lineHeight' => 17,
            'font' => 'helvetica',
        ]);

        $rows = [
            ['COURSE CODE/NAME', '{course_code} / {course_name_upper}'],
            ['DATE', '{exam_date}'],
            ['TIME', '{exam_time}'],
            ['VENUE', '{venue}'],
        ];
        foreach ($rows as $index => [$label, $value]) {
            $y = 80 + ($index * 7);
            $elements[] = $this->text('cover-info-label-'.($index + 1), $label, 25, $y, 45, 6, 10, ['bold' => true, 'font' => 'helvetica']);
            $elements[] = $this->text('cover-info-colon-'.($index + 1), ':', 71, $y, 4, 6, 10, ['bold' => true, 'font' => 'helvetica']);
            $elements[] = $this->text('cover-info-value-'.($index + 1), $value, 78, $y, 108, 6, 10, ['bold' => true, 'font' => 'helvetica']);
        }

        $elements[] = $this->text('cover-instructions-heading', 'INSTRUCTIONS :', 25, 111, 164, 6, 10, ['bold' => true, 'font' => 'helvetica']);
        $elements[] = $this->text(
            'cover-instructions',
            "1. This examination paper has **{question_count_words} ({question_count}) questions** in **{page_count_words} ({page_count}) printed pages** excluding the cover page.\n".
                '2. Answer **ALL** questions in the space provided.'."\n".
                '3. You are **NOT ALLOWED** to remove the examination paper from the examination hall.'."\n".
                '4. Candidates are subject to the **UUM ACADEMIC DISHONESTY REGULATION PROCEDURES.**',
            27,
            122,
            160,
            56,
            11,
            ['lineHeight' => 12.5, 'font' => 'helvetica'],
        );

        $elements = [
            ...$elements,
            $this->text('cover-matric-label', 'MATRIC NO.:', 25, 184, 29, 6, 10, ['bold' => true, 'font' => 'helvetica']),
            $this->line('cover-matric-underline', 52, 190.5, 81, 1),
            $this->text('cover-matric-words', '(in words)', 67, 193, 48, 5, 9, ['bold' => true, 'font' => 'helvetica', 'align' => 'center']),
            $this->boxes('cover-matric-boxes', 137, 183.5, 6, 6, 6, 0),
            $this->text('cover-matric-numbers', '(in numbers)', 137, 193, 48, 5, 9, ['bold' => true, 'font' => 'helvetica', 'align' => 'center']),
            $this->text('cover-ic-label', 'IDENTIFICATION CARD NO.:', 25, 200, 61, 6, 10, ['bold' => true, 'font' => 'helvetica']),
            $this->boxes('cover-ic-boxes-first', 87, 199.5, 6, 6.5, 4.5, 0),
            $this->boxes('cover-ic-boxes-middle', 129, 199.5, 2, 6.5, 4.5, 0),
            $this->boxes('cover-ic-boxes-last', 145, 199.5, 4, 6.5, 4.5, 0),
            $this->text('cover-lecturer-label', 'LECTURER NAME:', 25, 212, 40, 6, 10, ['bold' => true, 'font' => 'helvetica']),
            $this->line('cover-lecturer-underline', 51, 218, 112, 1),
            $this->text('cover-group-label', 'GROUP:', 25, 223, 22, 6, 10, ['bold' => true, 'font' => 'helvetica']),
            $this->rect('cover-group-box', 51, 222, 13, 9, 0.6, null),
            $this->text('cover-table-label', 'TABLE NO.:', 110, 223, 27, 6, 10, ['bold' => true, 'font' => 'helvetica']),
            $this->boxes('cover-table-boxes', 135, 222, 4, 6.5, 6, 0),
            $this->text('cover-notice', "DO NOT OPEN THIS EXAMINATION PAPER UNTIL\nINSTRUCTED", 21, 240, 168, 19, 12, [
                'bold' => true,
                'align' => 'center',
                'valign' => 'middle',
                'font' => 'helvetica',
                'lineHeight' => 16.5,
            ]),
            $this->text('cover-bottom-banner', 'CONFIDENTIAL', 21, 266, 168, 8, 18, [
                'bold' => true,
                'align' => 'center',
                'font' => 'helvetica',
            ]),
        ];

        return $elements;
    }

    private function text(
        string $id,
        string $content,
        float $x,
        float $y,
        float $w,
        float $h,
        float $size,
        array $overrides = [],
    ): array {
        return array_merge([
            'id' => $id,
            'type' => 'text',
            'x' => $x,
            'y' => $y,
            'w' => $w,
            'h' => $h,
            'locked' => false,
            'hidden' => false,
            'content' => $content,
            'font' => 'times',
            'size' => $size,
            'bold' => false,
            'italic' => false,
            'underline' => false,
            'color' => '#000000',
            'align' => 'left',
            'valign' => 'top',
            'lineHeight' => $size * 1.2,
        ], $overrides);
    }

    private function rect(string $id, float $x, float $y, float $w, float $h, float $strokeWidth, ?string $fill): array
    {
        return [
            'id' => $id,
            'type' => 'rect',
            'x' => $x,
            'y' => $y,
            'w' => $w,
            'h' => $h,
            'locked' => false,
            'hidden' => false,
            'strokeWidth' => $strokeWidth,
            'strokeColor' => '#000000',
            'fill' => $fill,
        ];
    }

    private function line(string $id, float $x, float $y, float $w, float $h): array
    {
        return [
            'id' => $id,
            'type' => 'line',
            'x' => $x,
            'y' => $y,
            'w' => $w,
            'h' => $h,
            'locked' => false,
            'hidden' => false,
            'orientation' => 'horizontal',
            'strokeWidth' => 0.5,
            'strokeColor' => '#000000',
        ];
    }

    private function boxes(string $id, float $x, float $y, int $count, float $cellW, float $cellH, float $gap): array
    {
        return [
            'id' => $id,
            'type' => 'boxes',
            'x' => $x,
            'y' => $y,
            'w' => ($count * $cellW) + (($count - 1) * $gap),
            'h' => $cellH,
            'locked' => false,
            'hidden' => false,
            'count' => $count,
            'cellW' => $cellW,
            'cellH' => $cellH,
            'gap' => $gap,
            'strokeWidth' => 0.5,
        ];
    }
}
