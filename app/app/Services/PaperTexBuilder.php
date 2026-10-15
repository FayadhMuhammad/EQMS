<?php

namespace App\Services;

use Illuminate\Support\Facades\File;
use RuntimeException;

class PaperTexBuilder
{
    public function fallbackSettings(): array
    {
        // Removed in Batch 1D once schema-2 settings are the sole source; retained for legacy versions.
        $defaults = app(TemplateLayoutSettings::class)->defaults();

        return [
            'page' => ['logoHeightCm' => $defaults['page']['logoHeightCm']],
            'questions' => $defaults['questions'],
            'cover' => [
                'topBannerText' => $defaults['cover']['topBannerText'],
                'titleLinesText' => $defaults['cover']['titleLinesText'],
                'infoTableRows' => $defaults['cover']['infoTableRows'],
                'noticeText' => $defaults['cover']['noticeText'],
                'bottomBannerText' => $defaults['cover']['bottomBannerText'],
                'candidateBlockFields' => $defaults['cover']['candidateBlockFields'],
            ],
        ];
    }

    public function build(array $input, ?int $bodyPages = null): string
    {
        $settings = $this->mergeFallback($this->fallbackSettings(), $input['settings'] ?? []);
        $componentsPath = resource_path('latex/components.tex');
        if (! File::isFile($componentsPath)) {
            throw new RuntimeException('The PaperTexBuilder components file is missing.');
        }

        $course = $input['course'] ?? [];
        $paper = $input['paper'] ?? [];
        $sections = $input['sections'] ?? [];
        $values = [
            'course_code' => (string) ($course['code'] ?? ''),
            'course_name' => (string) ($course['name'] ?? ''),
            'course_name_upper' => mb_strtoupper((string) ($course['name'] ?? '')),
            'exam_type' => (string) ($paper['examType'] ?? ''),
            'semester_name' => (string) ($paper['semesterName'] ?? ''),
            'session' => (string) ($paper['session'] ?? ''),
            'exam_date' => (string) ($paper['examDate'] ?? ''),
            'exam_time' => (string) ($paper['examTime'] ?? ''),
            'venue' => (string) ($paper['venue'] ?? ''),
            'session_year' => (string) ($paper['session'] ?? ''),
            'page_number' => '',
            'question_count' => (string) ($paper['questionCount'] ?? $this->questionCount($sections)),
            'question_count_words' => (string) ($paper['questionCountWords'] ?? $this->numberWord($this->questionCount($sections))),
            'page_count' => (string) ($bodyPages ?? $paper['pageCount'] ?? 1),
            'page_count_words' => (string) ($bodyPages === null
                ? ($paper['pageCountWords'] ?? 'ONE')
                : $this->numberWord($bodyPages)),
            'title' => (string) ($paper['title'] ?? ''),
            'answer_in_space' => (bool) ($paper['answerInSpace'] ?? true),
        ];

        $fontPackage = match ($settings['page']['font']) {
            'helvetica' => "\\usepackage[scaled=0.92]{helvet}\n\\renewcommand{\\familydefault}{\\sfdefault}",
            'times' => '\\usepackage{mathptmx}',
            'palatino' => '\\usepackage{mathpazo}',
            default => '',
        };
        $logoFilename = $this->assetFilename($input['logoFilename'] ?? null);
        $questionCount = (int) ($paper['questionCount'] ?? $this->questionCount($sections));
        $source = <<<'TEX'
\documentclass[{{FONT_SIZE}}pt,a4paper]{article}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{textcomp}
\usepackage{amsmath}
{{FONT_PACKAGE}}
\usepackage[a4paper,left={{LEFT}}cm,right={{RIGHT}}cm,top={{TOP}}cm,bottom={{BOTTOM}}cm,headheight=15pt,headsep=0.8cm,footskip=1cm]{geometry}
\usepackage{graphicx}
\usepackage{enumitem}
\usepackage{listings}
\usepackage{needspace}
\usepackage{fancyhdr}
\usepackage{lastpage}
\usepackage{etoolbox}
\lstset{basicstyle=\ttfamily\small,frame=single,breaklines=true,columns=fixed,keepspaces=true,showstringspaces=false,upquote=true}
\makeatletter
\parindent=\z@
\parskip=\z@
\makeatother
\linespread{ {{LINE_SPACING}} }
\input{components.tex}
\pagestyle{fancy}
\fancyhf{}
{{HEADER_LEFT}}
{{HEADER_CENTER}}
{{HEADER_RIGHT}}
{{FOOTER_LEFT}}
{{FOOTER_CENTER}}
{{FOOTER_RIGHT}}
\makeatletter
\renewcommand{\headrulewidth}{\z@}
\renewcommand{\footrulewidth}{\z@}
\makeatother
\newcommand{\CourseCode}{ {{COURSE_CODE}} }
\newcommand{\CourseName}{ {{COURSE_NAME}} }
\newcommand{\ExamType}{ {{EXAM_TYPE}} }
\newcommand{\SemesterName}{ {{SEMESTER_NAME}} }
\newcommand{\SessionYear}{ {{SESSION}} }
\newcommand{\ExamDate}{ {{EXAM_DATE}} }
\newcommand{\ExamTime}{ {{EXAM_TIME}} }
\newcommand{\Venue}{ {{VENUE}} }
\newcommand{\QuestionCount}{ {{QUESTION_COUNT}} }
\newcommand{\QuestionCountWords}{ {{QUESTION_COUNT_WORDS}} }
\newcommand{\PageCount}{ {{PAGE_COUNT}} }
\newcommand{\PageCountWords}{ {{PAGE_COUNT_WORDS}} }
\begin{document}
\thispagestyle{empty}
\pagenumbering{gobble}
\setlength{\eqmscoverwidth}{\dimexpr\paperwidth-4cm-2\fboxrule\relax}
\hyphenpenalty=10000
\exhyphenpenalty=10000
{{COVER}}
\clearpage
\pagenumbering{arabic}
{{BODY}}
\EndOfQuestions
\end{document}
TEX;

        $cover = $this->cover($settings, $values, $logoFilename);
        $body = $this->body($sections, $settings, $values);
        $replacements = [
            '{{FONT_SIZE}}' => (string) $settings['page']['fontSize'],
            '{{FONT_PACKAGE}}' => $fontPackage,
            '{{LEFT}}' => $this->number($settings['page']['margins']['left']),
            '{{RIGHT}}' => $this->number($settings['page']['margins']['right']),
            '{{TOP}}' => $this->number($settings['page']['margins']['top']),
            '{{BOTTOM}}' => $this->number($settings['page']['margins']['bottom']),
            '{{LINE_SPACING}}' => $this->number($settings['page']['lineSpacing']),
            '{{HEADER_LEFT}}' => $this->fancyZone('header', 'L', $settings['header']['left'], $values),
            '{{HEADER_CENTER}}' => $this->fancyZone('header', 'C', $settings['header']['center'], $values),
            '{{HEADER_RIGHT}}' => $this->fancyZone('header', 'R', $settings['header']['right'], $values),
            '{{FOOTER_LEFT}}' => $this->fancyZone('footer', 'L', $settings['footer']['left'], $values),
            '{{FOOTER_CENTER}}' => $this->fancyZone('footer', 'C', $settings['footer']['center'], $values),
            '{{FOOTER_RIGHT}}' => $this->fancyZone('footer', 'R', $settings['footer']['right'], $values),
            '{{COURSE_CODE}}' => $this->escape($values['course_code']),
            '{{COURSE_NAME}}' => $this->escape($values['course_name']),
            '{{EXAM_TYPE}}' => $this->richText($values['exam_type']),
            '{{SEMESTER_NAME}}' => $this->richText($values['semester_name']),
            '{{SESSION}}' => $this->richText($values['session']),
            '{{EXAM_DATE}}' => $this->richText($values['exam_date']),
            '{{EXAM_TIME}}' => $this->richText($values['exam_time']),
            '{{VENUE}}' => $this->richText($values['venue']),
            '{{QUESTION_COUNT}}' => (string) $questionCount,
            '{{QUESTION_COUNT_WORDS}}' => $this->numberWord($questionCount),
            '{{PAGE_COUNT}}' => (string) ($bodyPages ?? 1),
            '{{PAGE_COUNT_WORDS}}' => $this->numberWord($bodyPages ?? 1),
            '{{COVER}}' => $cover,
            '{{BODY}}' => $body,
        ];

        return strtr($source, $replacements);
    }

    private function cover(array $settings, array $values, ?string $logoFilename): string
    {
        $cover = $settings['cover'];
        $parts = [
            "\\makeatletter\n\\setlength{\\fboxsep}{\\z@}\n\\setlength{\\fboxrule}{1.5pt}\n\\makeatother",
        ];

        if ($cover['topBanner']) {
            $bannerText = $this->replaceTokens($cover['topBannerText'], $values);
            $courseCode = $values['course_code'];
            if ($courseCode !== '' && str_starts_with($bannerText, $courseCode)) {
                $bannerSuffix = trim(substr($bannerText, strlen($courseCode)));
                $banner = '\\makebox[\\textwidth][c]{\\makebox[\\eqmscoverwidth][l]{\\rlap{\\LARGE\\bfseries '
                    .$this->richText($courseCode).'}\\makebox[\\eqmscoverwidth][c]{\\LARGE\\bfseries '
                    .$this->richText($bannerSuffix).'}}}';
            } else {
                $banner = '\\makebox[\\textwidth][c]{\\makebox[\\eqmscoverwidth][c]{\\LARGE\\bfseries '
                    .$this->richText($bannerText).'}}';
            }
            $parts[] = '\\vspace{2.5cm}'.$banner.'\\par\\vspace{3mm}';
        }
        $parts[] = '\\makebox[\\textwidth][c]{\\CoverFrame{\\parbox{\\eqmscoverwidth}{%';
        if ($cover['logo']) {
            $logo = $logoFilename === null
                ? '\\fbox{\\parbox[c][2cm][c]{5cm}{\\centering\\bfseries LOGO PLACEHOLDER}}'
                : '\\includegraphics[width=5cm,height=2cm,keepaspectratio]{'.$this->escape(pathinfo($logoFilename, PATHINFO_FILENAME)).'}';
            $parts[] = '\\CoverBand{\\centering '.$logo.'}';
        }
        if ($cover['titleLines']) {
            $lines = array_map(fn (string $line): string => $this->richText($this->replaceTokens($line, $values)), $cover['titleLinesText']);
            $parts[] = '\\CoverBand{\\centering\\Large\\bfseries '.implode('\\\\ ', $lines).'}';
        }
        if ($cover['infoTable']) {
            $rows = array_map(
                fn (array $row): string => '\\textbf{'.$this->richText($this->replaceTokens($row['label'], $values)).'} & : & '
                    .'\\textbf{'.$this->richText($this->replaceTokens($row['value'], $values)).'} \\\\',
                $cover['infoTableRows'],
            );
            $parts[] = '\\CoverBand{\\begin{tabular}{@{}l@{\\hspace{3mm}}c@{\\hspace{3mm}}l@{}}'.implode('', $rows).'\\end{tabular}}';
        }
        if ($cover['instructions']) {
            $instructions = array_map(
                fn (string $instruction): string => '\\item '.$this->richText($this->replaceTokens($instruction, $values)),
                $settings['instructions'],
            );
            $parts[] = '\\CoverBand{\\vspace{1mm}\\textbf{INSTRUCTIONS :}\\par\\vspace{3mm}'
                .'\\begin{enumerate}[leftmargin=8mm,itemsep=2mm,parsep=0pt,topsep=1mm]'
                .implode('', $instructions).'\\end{enumerate}\\vspace{10mm}}';
        }
        if ($cover['candidateBlock']) {
            $candidate = $cover['candidateBlockFields'];
            $candidateRows = [];
            if ($candidate['matricNo']) {
                $numberBoxes = implode('', array_fill(0, 6, '\\CandidateBox{0.7cm}'));
                $candidateRows[] = '\\textbf{MATRIC NO.:}\\ '
                    .'\\makebox[8cm][l]{\\raisebox{-2mm}{\\underline{\\hspace{8cm}}}}'
                    .'\\hspace{0.5cm}\\raisebox{-2mm}{'.$numberBoxes.'}\\par'
                    .'\\makebox[13cm][c]{\\textbf{(in words)}}\\hspace{0.5cm}'
                    .'\\makebox[-2cm][c]{\\textbf{(in numbers)}}\\par\\vspace{3mm}';
            }
            if ($candidate['icNo']) {
                $identificationBoxes = implode('', array_fill(0, 6, '\\CandidateBox{0.7cm}'))
                    .'\\ \\ '
                    .implode('', array_fill(0, 2, '\\CandidateBox{0.7cm}'))
                    .'\\ \\ '
                    .implode('', array_fill(0, 4, '\\CandidateBox{0.7cm}'));
                $candidateRows[] = '\\textbf{IDENTIFICATION CARD NO.:}\\ \\hspace{0.7cm}'.$identificationBoxes
                    .'\\par\\vspace{3mm}';
            }
            if ($candidate['lecturerName']) {
                $candidateRows[] = '\\textbf{LECTURER NAME:}\\ \\raisebox{-2mm}{\\underline{\\hspace{10cm}}}'
                    .'\\par\\vspace{3mm}';
            }
            if ($candidate['group'] || $candidate['tableNo']) {
                $group = $candidate['group']
                    ? '\\textbf{GROUP:}\\ \\hspace{1cm}\\CandidateBox{1.2cm}'
                    : '';
                $table = $candidate['tableNo']
                    ? '\\textbf{TABLE NO.:}\\ '.str_repeat('\\CandidateBox{0.7cm}', 4)
                    : '';
                $candidateRows[] = '\\makebox[13.6cm][l]{'.$group.'\\hfill'.$table.'}';
            }
            if ($candidateRows !== []) {
                $parts[] = '\\CoverBand{\\begin{minipage}{\\linewidth}'
                    .implode('', $candidateRows)
                    .'\\end{minipage}}';
            }
        }
        if ($cover['notice']) {
            $notice = $this->replaceTokens($cover['noticeText'], $values);
            if (trim($notice) === 'DO NOT OPEN THIS EXAMINATION PAPER UNTIL INSTRUCTED') {
                $notice = '\\CoverNotice{DO NOT OPEN THIS EXAMINATION PAPER UNTIL}{INSTRUCTED}';
            } else {
                $notice = '\\centering\\Large\\bfseries '.$this->richText($notice);
            }
            $parts[] = '\\CoverLastBand{'.$notice.'}';
        }
        $parts[] = '}}}';
        if ($cover['bottomBanner']) {
            $parts[] = '\\par\\vspace{3mm}{\\centering\\LARGE\\bfseries '
                .$this->richText($this->replaceTokens($cover['bottomBannerText'], $values)).'\\par}\\vspace{2.5cm}';
        }

        return implode("\n", $parts);
    }

    private function body(array $sections, array $settings, array $values): string
    {
        $output = [];
        $answerSpacePerMark = (float) $settings['page']['answerSpacePerMark'];
        $minimumAnswerSpace = (float) $settings['questions']['minAnswerSpaceCm'];
        foreach ($sections as $sectionIndex => $section) {
            if ($sectionIndex > 0) {
                $output[] = '\\clearpage';
            }
            $sectionMarks = array_sum(array_map(
                fn (array $question): float => $this->questionMarks($question),
                $section['questions'] ?? [],
            ));
            $output[] = '\\noindent{\\normalsize\\bfseries '.$this->escape((string) ($section['title'] ?? '')).' ('
                .$this->number($sectionMarks).' MARKS)\\par}';
            if (! empty($section['instructions'])) {
                $output[] = '\\vspace{2mm}\\noindent\\textbf{INSTRUCTION:} '
                    .$this->escape((string) $section['instructions']).'\\par\\vspace{3mm}';
            }
            foreach ($section['questions'] ?? [] as $question) {
                $label = (int) $question['number'];
                $label = $settings['questions']['numberStyle'] === 'paren' ? '('.$label.')' : $label.'.';
                $keep = $settings['questions']['keepTogether'] ? '1' : '0';
                $parts = $question['parts'] ?? [];
                $choices = $question['choices'] ?? [];
                $answerSpace = $parts === []
                    ? $choices !== [] ? 0 : (isset($question['answerSpaceCm'])
                        ? (float) $question['answerSpaceCm']
                        : max($minimumAnswerSpace, (float) $question['marks'] * $answerSpacePerMark))
                    : array_sum(array_map(
                        fn (array $part): float => isset($part['answerSpaceCm'])
                            ? (float) $part['answerSpaceCm']
                            : max($minimumAnswerSpace, (float) $part['marks'] * $answerSpacePerMark),
                        $parts,
                    ));
                if (! (bool) ($values['answer_in_space'] ?? true)) {
                    $answerSpace = 0;
                }
                $output[] = '\\QuestionStart{'.$label.'}{'.$this->number($settings['questions']['spaceBeforeQuestionMm']).'}{'
                    .$keep.'}{'.$this->number($answerSpace).'}';
                $output[] = isset($question['stemLatex'])
                    ? (string) $question['stemLatex']
                    : $this->escape((string) ($question['stem'] ?? ''));
                if ($choices !== []) {
                    $output[] = '\\begin{enumerate}[label=\\Alph*.,leftmargin=1cm,itemsep=0.3ex,topsep=0.5ex]';
                    foreach ($choices as $choice) {
                        $output[] = '\\item '.$choice;
                    }
                    $output[] = '\\end{enumerate}';
                }
                if (isset($question['inlineCode'])) {
                    $output[] = '\\texttt{\\detokenize{'.$this->escapeCode((string) $question['inlineCode']).'}}';
                }
                if (isset($question['codeBlock'])) {
                    $output[] = '\\begin{verbatim}'."\n".$this->safeVerbatim((string) $question['codeBlock']).'\\end{verbatim}';
                }
                $output[] = '\\QuestionTextEnd';

                if ($parts === []) {
                    if ($choices === []) {
                        $this->appendMarks($output, (float) $question['marks'], $settings['questions']['marksPosition']);
                    }
                    if ((bool) ($values['answer_in_space'] ?? true)) {
                        $space = $choices !== [] ? 0 : (isset($question['answerSpaceCm'])
                            ? (float) $question['answerSpaceCm']
                            : max($minimumAnswerSpace, (float) $question['marks'] * $answerSpacePerMark));
                        if ($space > 0) {
                            $output[] = $this->answerSpace($space, $settings);
                        }
                    }

                    continue;
                }

                foreach ($parts as $part) {
                    $partLabel = (string) $part['label'];
                    if ($settings['questions']['partStyle'] === 'wrapped') {
                        $partLabel = '('.trim($partLabel, '()').')';
                    } else {
                        $partLabel = trim($partLabel, '()').')';
                    }
                    $output[] = '\\PartStart{'.$this->escape($partLabel).'}{'
                        .$this->number($settings['questions']['spaceBeforePartMm']).'}';
                    $output[] = isset($part['stemLatex'])
                        ? (string) $part['stemLatex']
                        : $this->escape((string) ($part['stem'] ?? ''));
                    $output[] = '\\PartTextEnd';
                    $this->appendMarks($output, (float) $part['marks'], $settings['questions']['marksPosition']);
                    if ((bool) ($values['answer_in_space'] ?? true)) {
                        $space = isset($part['answerSpaceCm'])
                            ? (float) $part['answerSpaceCm']
                            : max($minimumAnswerSpace, (float) $part['marks'] * $answerSpacePerMark);
                        $output[] = $this->answerSpace($space, $settings);
                    }
                }
            }
        }

        return implode("\n", $output);
    }

    private function appendMarks(array &$output, int|float $marks, string $position): void
    {
        $label = $this->number($marks).' '.($marks === 1.0 ? 'mark' : 'marks');
        if ($position === 'inline_right') {
            $output[] = '\\hfill\\textbf{('.$label.')}\\par';

            return;
        }
        $output[] = '\\QuestionMarks{'.$label.'}';
    }

    private function answerSpace(float $space, array $settings): string
    {
        if ($settings['questions']['answerArea'] === 'blank') {
            return '\\AnswerBlank{'.$this->number($space).'}';
        }

        $lineGap = (float) $settings['questions']['lineGapMm'];
        $lineCount = max(1, (int) floor(($space * 10) / $lineGap));

        return '\\AnswerLines{'.$lineCount.'}{'.$this->number($lineGap).'}';
    }

    private function fancyZone(string $section, string $side, array $items, array $values): string
    {
        $formatted = [];
        foreach ($items as $item) {
            $field = $item['field'];
            $text = $field === 'page_number' ? '\\thepage' : $this->escape($values[$field] ?? '');
            $style = $item['style'];
            if ($style['size'] === 'small') {
                $text = '{\\small '.$text.'}';
            } elseif ($style['size'] === 'large') {
                $text = '{\\large '.$text.'}';
            }
            if ($style['bold']) {
                $text = '\\textbf{'.$text.'}';
            }
            if ($style['italic']) {
                $text = '\\textit{'.$text.'}';
            }
            if ($style['underline']) {
                $text = '\\underline{'.$text.'}';
            }
            $formatted[] = $text;
        }
        $command = $section === 'header' ? 'fancyhead' : 'fancyfoot';

        return '\\'.$command.'['.$side.']{'.implode('\\quad ', $formatted).'}';
    }

    private function replaceTokens(string $text, array $values): string
    {
        return preg_replace_callback('/\{([a-z_]+)\}/', static fn (array $match): string => $values[$match[1]] ?? $match[0], $text);
    }

    private function richText(string $text): string
    {
        $segments = preg_split('/(\*\*.*?\*\*)/s', $text, -1, PREG_SPLIT_DELIM_CAPTURE);
        $formatted = '';
        foreach ($segments as $segment) {
            if (str_starts_with($segment, '**') && str_ends_with($segment, '**')) {
                $formatted .= '\\textbf{'.$this->escape(substr($segment, 2, -2)).'}';
            } else {
                $formatted .= $this->escape($segment);
            }
        }

        return $formatted;
    }

    private function escape(string $value): string
    {
        return strtr($value, [
            '\\' => '\\textbackslash{}',
            '{' => '\\{',
            '}' => '\\}',
            '$' => '\\$',
            '&' => '\\&',
            '#' => '\\#',
            '%' => '\\%',
            '_' => '\\_',
            '^' => '\\textasciicircum{}',
            '~' => '\\textasciitilde{}',
        ]);
    }

    private function escapeCode(string $value): string
    {
        return str_replace(['{', '}'], ['\\{', '\\}'], $value);
    }

    private function safeVerbatim(string $value): string
    {
        return str_replace('\\end{verbatim}', '\\end {verbatim}', $value);
    }

    private function assetFilename(mixed $filename): ?string
    {
        return is_string($filename) && preg_match('/\A[a-zA-Z0-9_.-]+\.(?:png|jpe?g)\z/', $filename)
            ? $filename
            : null;
    }

    private function questionCount(array $sections): int
    {
        return array_sum(array_map(static fn (array $section): int => count($section['questions'] ?? []), $sections));
    }

    private function questionMarks(array $question): float
    {
        $parts = $question['parts'] ?? [];

        return $parts === []
            ? (float) ($question['marks'] ?? 0)
            : array_sum(array_map(static fn (array $part): float => (float) $part['marks'], $parts));
    }

    private function numberWord(int $number): string
    {
        $words = [0 => 'ZERO', 1 => 'ONE', 2 => 'TWO', 3 => 'THREE', 4 => 'FOUR', 5 => 'FIVE', 6 => 'SIX', 7 => 'SEVEN', 8 => 'EIGHT', 9 => 'NINE', 10 => 'TEN'];

        return $words[$number] ?? (string) $number;
    }

    private function number(int|float|string $value): string
    {
        return rtrim(rtrim(number_format((float) $value, 2, '.', ''), '0'), '.');
    }

    private function mergeFallback(array $fallback, array $settings): array
    {
        foreach ($fallback as $key => $value) {
            if (! array_key_exists($key, $settings)) {
                $settings[$key] = $value;
            } elseif (is_array($value) && is_array($settings[$key])
                && ! array_is_list($value) && ! array_is_list($settings[$key])) {
                $settings[$key] = $this->mergeFallback($value, $settings[$key]);
            }
        }

        return $settings;
    }
}
