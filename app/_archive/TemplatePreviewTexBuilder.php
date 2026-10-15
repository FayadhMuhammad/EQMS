<?php

namespace App\Services;

use RuntimeException;

class TemplatePreviewTexBuilder
{
    public function __construct(private readonly TemplateLayoutSettings $settings)
    {
    }

    public function build(string $source, array $rawSettings, ?string $logoExtension = 'png'): string
    {
        $settings = $this->settings->normalize($rawSettings);
        $page = $settings['page'];
        if ($logoExtension !== null) {
            if (! in_array($logoExtension, ['png', 'jpg', 'jpeg'], true)) {
                throw new RuntimeException('The selected logo format is not supported.');
            }
            $source = str_replace('uum_logo.png', 'uum_logo.'.$logoExtension, $source);
        }

        $source = $this->replaceOnce(
            $source,
            '~\\\\documentclass\[\d+pt,a4paper\]\{article\}~',
            '\\documentclass['.$page['fontSize'].'pt,a4paper]{article}',
            'document class',
        );
        $geometry = sprintf(
            '\\usepackage[a4paper,left=%scm,right=%scm,top=%scm,bottom=%scm,headheight=15pt,headsep=0.8cm,footskip=1cm]{geometry}',
            $this->dimension($page['margins']['left']),
            $this->dimension($page['margins']['right']),
            $this->dimension($page['margins']['top']),
            $this->dimension($page['margins']['bottom']),
        );
        $source = $this->replaceOnce(
            $source,
            '~\\\\usepackage\[a4paper,left=.*?footskip=1cm\]\{geometry\}~s',
            $geometry,
            'page margins',
        );

        $fontPackage = match ($page['font']) {
            'helvetica' => "\\usepackage[scaled=0.92]{helvet}\n\\renewcommand{\\familydefault}{\\sfdefault}",
            'computer-modern' => '',
            'times' => "\\usepackage{mathptmx}",
            default => throw new RuntimeException('The selected font is not supported.'),
        };
        $source = $this->replaceOnce(
            $source,
            '~\\\\usepackage\[scaled=0\.92\]\{helvet\}[^\r\n]*~',
            $fontPackage,
            'font package',
        );
        $source = $this->replaceOnce(
            $source,
            '~^\\\\renewcommand\{\\\\familydefault\}\{\\\\sfdefault\}\s*$~m',
            $page['font'] === 'helvetica' ? '\\renewcommand{\\familydefault}{\\sfdefault}' : '',
            'font family',
        );
        $source = $this->replaceOnce(
            $source,
            '~^\\\\linespread\{[0-9.]+\}$~m',
            '\\linespread{'.$page['lineSpacing'].'}',
            'line spacing',
        );

        foreach (['header', 'footer'] as $section) {
            foreach (['left' => 'L', 'center' => 'C', 'right' => 'R'] as $zone => $position) {
                $value = $this->formatZone($settings[$section][$zone]);
                $command = $section === 'header' ? 'fancyhead' : 'fancyfoot';
                $source = $this->replaceOnce(
                    $source,
                    '~^\\\\'.$command.'\['.$position.'\]\{.*\}$~m',
                    '\\'.$command.'['.$position.']{'.$value.'}',
                    "{$section} {$zone}",
                );
            }
        }

        foreach ($settings['cover'] as $name => $enabled) {
            if (! $enabled) {
                $source = $this->removeCoverSection($source, $name);
            }
        }

        $source = $this->replaceOnce(
            $source,
            '~% TEMPLATE-INSTRUCTIONS-BEGIN.*?% TEMPLATE-INSTRUCTIONS-END~s',
            "% TEMPLATE-INSTRUCTIONS-BEGIN\n".$this->instructionList($settings['instructions'])."\n% TEMPLATE-INSTRUCTIONS-END",
            'cover instructions',
        );

        $space = (float) $page['answerSpacePerMark'];
        $source = preg_replace_callback(
            '~\\\\Marks\{(\d+)\}(\s*\\\\AnswerSpace\{)[0-9.]+cm(\})~',
            fn (array $matches): string => '\\Marks{'.$matches[1].'}'.$matches[2]
                .$this->dimension((float) $matches[1] * $space).'cm'.$matches[3],
            $source,
        );
        if ($source === null) {
            throw new RuntimeException('Could not apply the answer-space setting to the preview.');
        }

        return $source;
    }

    private function replaceOnce(string $source, string $pattern, string $replacement, string $label): string
    {
        $result = preg_replace_callback($pattern, fn (): string => $replacement, $source, 1, $count);
        if ($result === null || $count !== 1) {
            throw new RuntimeException("The UUM sample is missing its {$label} marker.");
        }

        return $result;
    }

    private function removeCoverSection(string $source, string $name): string
    {
        $result = preg_replace(
            '~^[ \t]*% TEMPLATE-COVER-'.$name.'-BEGIN\s*\R.*?^[ \t]*% TEMPLATE-COVER-'.$name.'-END\s*\R?~ms',
            '',
            $source,
            1,
            $count,
        );
        if ($result === null || $count !== 1) {
            throw new RuntimeException("The UUM sample is missing the {$name} cover marker.");
        }

        return $result;
    }

    private function formatZone(array $items): string
    {
        $values = [
            'course_code' => '\\CourseCode',
            'course_name' => '\\CourseName',
            'exam_date' => '\\ExamDate',
            'exam_time' => '\\ExamTime',
            'venue' => '\\Venue',
            'session_year' => '\\SessionYear',
            'exam_type' => '\\ExamType',
            'page_number' => '\\thepage',
        ];

        return implode('\\quad ', array_map(function (array $item) use ($values): string {
            $value = $values[$item['field']];
            $style = $item['style'];
            $value = match ($style['size'] ?? 'normal') {
                'small' => '{\\small '.$value.'}',
                'large' => '{\\large '.$value.'}',
                default => $value,
            };
            foreach (['underline' => 'underline', 'italic' => 'textit', 'bold' => 'textbf'] as $key => $command) {
                if ($style[$key] ?? false) {
                    $value = '\\'.$command.'{'.$value.'}';
                }
            }

            return $value;
        }, $items));
    }

    private function instructionList(array $instructions): string
    {
        $items = [];
        foreach ($instructions as $instruction) {
            $placeholders = [
                '{course_code}' => '\\CourseCode',
                '{exam_date}' => '\\ExamDate',
                '{exam_time}' => '\\ExamTime',
                '{venue}' => '\\Venue',
                '{question_count_words}' => '\\QuestionCountWords',
                '{question_count}' => '\\QuestionCount',
                '{page_count_words}' => '\\PageCountWords',
                '{page_count}' => '\\PageCount',
                '{session_year}' => '\\SessionYear',
            ];
            $tokens = [];
            $instruction = preg_replace_callback(
                '/\{(?:course_code|exam_date|exam_time|venue|question_count_words|question_count|page_count_words|page_count|session_year)\}/',
                function (array $matches) use (&$tokens, $placeholders): string {
                    $token = 'TEMPLATEPLACEHOLDER'.count($tokens).'TOKEN';
                    $tokens[$token] = $placeholders[$matches[0]];

                    return $token;
                },
                $instruction,
            );
            if ($instruction === null) {
                throw new RuntimeException('Could not prepare an instruction for the preview.');
            }

            $escaped = $this->escapeLatex($instruction);
            $items[] = '\\item '.strtr($escaped, $tokens);
        }

        return "\\begin{enumerate}[leftmargin=8mm,itemsep=2mm]\n"
            .implode("\n", $items)
            ."\n\\end{enumerate}";
    }

    private function escapeLatex(string $text): string
    {
        return strtr($text, [
            '\\' => '\\textbackslash{}',
            '&' => '\\&',
            '%' => '\\%',
            '$' => '\\$',
            '#' => '\\#',
            '_' => '\\_',
            '{' => '\\{',
            '}' => '\\}',
            '~' => '\\textasciitilde{}',
            '^' => '\\textasciicircum{}',
        ]);
    }

    private function dimension(int|float|string $value): string
    {
        return rtrim(rtrim(number_format((float) $value, 2, '.', ''), '0'), '.');
    }
}
