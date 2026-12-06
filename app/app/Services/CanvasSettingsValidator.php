<?php

namespace App\Services;

use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class CanvasSettingsValidator
{
    private const FONT_FAMILIES = ['times', 'helvetica', 'palatino', 'courier', 'lmodern'];

    private const COVER_PLACEHOLDERS = [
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

    private const INNER_PLACEHOLDERS = [
        ...self::COVER_PLACEHOLDERS,
        'page',
        'total_pages',
    ];

    public function validate(array $settings, array $defaults): array
    {
        $settings = $this->mergeDefaults($defaults, $settings);
        $validator = Validator::make($settings, [
            'schema' => ['required', 'integer', 'in:3'],
            'page' => ['required', 'array'],
            'page.margins' => ['required', 'array'],
            'page.margins.top' => ['required', 'numeric', 'between:1,5'],
            'page.margins.bottom' => ['required', 'numeric', 'between:1,5'],
            'page.margins.left' => ['required', 'numeric', 'between:1,5'],
            'page.margins.right' => ['required', 'numeric', 'between:1,5'],
            'page.font' => ['required', 'in:helvetica,computer-modern,times,palatino,courier,lmodern'],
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
            'instructions' => ['sometimes', 'array', 'max:8'],
            'instructions.*' => ['string', 'max:600'],
            'cover' => ['required', 'array'],
            'cover.elements' => ['required', 'array', 'max:80'],
            'inner' => ['required', 'array'],
            'inner.elements' => ['required', 'array', 'max:80'],
            'logo_path' => ['sometimes', 'string', 'regex:/\Atemplate-logos\/[a-f0-9-]{36}\.(png|jpg|jpeg)\z/i'],
        ]);
        if ($validator->fails()) {
            $errors = [];
            foreach ($validator->errors()->messages() as $field => $messages) {
                $errors['layout_settings_json.'.$field] = $messages;
            }
            throw ValidationException::withMessages($errors);
        }

        $normalized = $validator->validated();
        $normalized['schema'] = 3;
        $normalized['cover']['elements'] = array_values($normalized['cover']['elements']);
        $normalized['inner']['elements'] = array_values($normalized['inner']['elements']);
        $normalized['instructions'] = $normalized['instructions'] ?? [];
        $errors = [];
        $imageIds = [];

        foreach (['cover', 'inner'] as $canvas) {
            $seenIds = [];
            foreach ($normalized[$canvas]['elements'] as $index => &$element) {
                $base = "layout_settings_json.{$canvas}.elements.{$index}";
                if (! is_array($element)) {
                    $errors["{$base}.type"][] = 'Each element must be an object.';
                    continue;
                }
                $id = $element['id'] ?? null;
                $elementName = is_string($id) && $id !== '' ? $id : (string) ($index + 1);
                $elementBase = "layout_settings_json.{$canvas}.elements.{$index}";
                $this->validateElement($element, $canvas, $elementName, $elementBase, $normalized['page'], $errors);
                if (is_string($id) && $id !== '') {
                    if (isset($seenIds[$id])) {
                        $errors["{$elementBase}.id"][] = "Element {$elementName} has a duplicate id on the {$canvas} canvas.";
                    }
                    $seenIds[$id] = true;
                }
                if (($element['type'] ?? null) === 'image' && is_string($element['assetId'] ?? null)) {
                    $imageIds[$element['assetId']] = true;
                }
            }
            unset($element);
        }

        if (count($imageIds) > 10) {
            $errors['layout_settings_json.cover.elements'][] = 'A template version may reference at most 10 images.';
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
        $this->validateInstructions($normalized['instructions'], $errors);
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        return $normalized;
    }

    private function validateElement(
        array &$element,
        string $canvas,
        string $name,
        string $base,
        array $page,
        array &$errors,
    ): void {
        $element['locked'] = $element['locked'] ?? false;
        $element['hidden'] = $element['hidden'] ?? false;
        $rules = [
            'id' => ['required', 'string', 'max:100'],
            'type' => ['required', 'in:text,image,rect,line,boxes'],
            'x' => ['required', 'numeric', 'between:0,210'],
            'y' => ['required', 'numeric', 'between:0,297'],
            'w' => ['required', 'numeric', 'between:1,210'],
            'h' => ['required', 'numeric', 'between:1,297'],
            'locked' => ['required', 'boolean'],
            'hidden' => ['required', 'boolean'],
            'groupId' => ['sometimes', 'nullable', 'string', 'max:100'],
        ];
        $type = $element['type'] ?? null;
        if ($type === 'boxes' && ($element['id'] ?? null) === 'cover-matric-boxes') {
            $element['count'] = 6;
        }
        if (preg_match('/\Alegacy-(?:header|footer)-(?:left|center|right)\z/', (string) ($element['id'] ?? '')) === 1) {
            foreach (['x', 'y', 'w', 'h'] as $coordinate) {
                if (isset($element[$coordinate]) && is_numeric($element[$coordinate])) {
                    $element[$coordinate] = round((float) $element[$coordinate], 1);
                }
            }
        }
        if ($type === 'text') {
            $rules += [
                'content' => ['required', 'string', 'max:600'],
                'font' => ['required', 'in:'.implode(',', self::FONT_FAMILIES)],
                'size' => ['required', 'numeric', 'between:6,72'],
                'bold' => ['required', 'boolean'],
                'italic' => ['required', 'boolean'],
                'underline' => ['required', 'boolean'],
                'color' => ['required', 'regex:/\A#[0-9a-f]{6}\z/i'],
                'align' => ['required', 'in:left,center,right,justify'],
                'valign' => ['required', 'in:top,middle,bottom'],
                'lineHeight' => ['required', 'numeric', 'gt:0'],
            ];
        } elseif ($type === 'image') {
            $rules['assetId'] = ['required', 'string', 'max:100', 'regex:/\A(?:uum-logo|[a-f0-9-]{36})\z/i'];
        } elseif ($type === 'rect') {
            $rules += [
                'strokeWidth' => ['required', 'numeric', 'between:0,5'],
                'strokeColor' => ['required', 'regex:/\A#[0-9a-f]{6}\z/i'],
                'fill' => ['present', 'nullable', 'regex:/\A#[0-9a-f]{6}\z/i'],
            ];
        } elseif ($type === 'line') {
            $rules += [
                'orientation' => ['required', 'in:horizontal,vertical'],
                'strokeWidth' => ['required', 'numeric', 'between:0,5'],
                'strokeColor' => ['required', 'regex:/\A#[0-9a-f]{6}\z/i'],
            ];
        } elseif ($type === 'boxes') {
            $rules += [
                'count' => ['required', 'integer', 'between:1,20'],
                'cellW' => ['required', 'numeric', 'min:1'],
                'cellH' => ['required', 'numeric', 'min:1'],
                'gap' => ['required', 'numeric', 'min:0'],
                'strokeWidth' => ['required', 'numeric', 'between:0,5'],
            ];
        }

        $validator = Validator::make($element, $rules);
        if ($validator->fails()) {
            foreach ($validator->errors()->messages() as $field => $messages) {
                foreach ($messages as $message) {
                    $errors["{$base}.{$field}"][] = "Element {$name}: {$message}";
                }
            }
        }
        if ($type === 'boxes' && isset($element['count'], $element['cellW']) && is_numeric($element['count']) && is_numeric($element['cellW'])) {
            $element['gap'] = 0;
            $element['w'] = (int) $element['count'] * (float) $element['cellW'];
        }

        foreach (['x', 'y', 'w', 'h'] as $coordinate) {
            if (isset($element[$coordinate]) && is_numeric($element[$coordinate])) {
                $value = (float) $element[$coordinate];
                if (abs($value * 10 - round($value * 10)) > 0.00001) {
                    $errors["{$base}.{$coordinate}"][] = "Element {$name}: {$coordinate} must use 0.1 mm precision.";
                }
            }
        }
        if (isset($element['x'], $element['w']) && is_numeric($element['x']) && is_numeric($element['w'])
            && (float) $element['x'] + (float) $element['w'] > 210) {
            $errors["{$base}.w"][] = "Element {$name}: width extends beyond the A4 page.";
        }
        if (isset($element['y'], $element['h']) && is_numeric($element['y']) && is_numeric($element['h'])
            && (float) $element['y'] + (float) $element['h'] > 297) {
            $errors["{$base}.h"][] = "Element {$name}: height extends beyond the A4 page.";
        }
        if ($type === 'boxes' && isset($element['count'], $element['cellW'], $element['gap'], $element['x'])
            && (float) $element['x'] + ((int) $element['count'] * (float) $element['cellW'])
                + (((int) $element['count'] - 1) * (float) $element['gap']) > 210) {
            $errors["{$base}.count"][] = "Element {$name}: writing boxes extend beyond the A4 page.";
        }
        if ($canvas === 'inner' && isset($element['y'], $element['h']) && is_numeric($element['y']) && is_numeric($element['h'])) {
            $headerLimit = (float) $page['margins']['top'] * 10;
            $footerStart = 297 - ((float) $page['margins']['bottom'] * 10);
            $y = (float) $element['y'];
            $bottom = $y + (float) $element['h'];
            if (! ($bottom <= $headerLimit || $y >= $footerStart)) {
                $errors["{$base}.y"][] = "Element {$name}: inner-page elements must fit entirely in the header or footer band.";
            }
        }

        if ($type === 'text' && is_string($element['content'] ?? null)) {
            $allowed = $canvas === 'cover' ? self::COVER_PLACEHOLDERS : self::INNER_PLACEHOLDERS;
            preg_match_all('/\{([^{}]+)\}/', $element['content'], $matches);
            foreach ($matches[1] as $placeholder) {
                if (! in_array($placeholder, $allowed, true)) {
                    $errors["{$base}.content"][] = "Element {$name}: unknown or unavailable placeholder {{$placeholder}}.";
                }
            }
        }
    }

    private function validateInstructions(array $instructions, array &$errors): void
    {
        foreach ($instructions as $index => $instruction) {
            preg_match_all('/\{([^{}]+)\}/', $instruction, $matches);
            foreach ($matches[1] as $placeholder) {
                if (! in_array($placeholder, self::COVER_PLACEHOLDERS, true)) {
                    $errors["layout_settings_json.instructions.{$index}"][] = "Unknown or unavailable placeholder {{$placeholder}}.";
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
