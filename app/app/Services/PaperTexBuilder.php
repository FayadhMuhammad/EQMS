<?php

namespace App\Services;

use Illuminate\Support\Facades\File;
use RuntimeException;

class PaperTexBuilder
{
    public function __construct(
        private readonly CanvasLatexRenderer $canvasRenderer,
        private readonly HtmlToLatexService $htmlToLatex,
    ) {}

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
        if (array_key_exists('mode', $input)) {
            if ($input['mode'] === 'scheme') {
                throw new RuntimeException('Scheme paper rendering is not implemented.');
            }
            if ($input['mode'] !== 'paper') {
                throw new RuntimeException('Unsupported paper rendering mode.');
            }

            return $this->buildCanvasPaper($input, $bodyPages);
        }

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

    /**
     * Return compiler assets for a schema-3 paper input.
     *
     * @return array<string,string>
     */
    public function assets(array $input): array
    {
        $assets = ['components.tex' => resource_path('latex/components.tex')];
        foreach ($this->canvasImageFiles($input['images'] ?? []) as $assetId => $filename) {
            $image = $input['images'][$assetId];
            $path = $image['path'] ?? null;
            if (! is_string($path) || ! is_file($path)) {
                throw new RuntimeException("Canvas image asset {$assetId} is missing.");
            }
            $assets[$filename] = $path;
        }

        return $assets;
    }

    private function buildCanvasPaper(array $input, ?int $bodyPages): string
    {
        $defaults = app(TemplateLayoutSettings::class)->defaults();
        $settings = is_array($input['settings'] ?? null) ? $input['settings'] : [];
        $page = $this->mergeFallback($defaults['page'], is_array($settings['page'] ?? null) ? $settings['page'] : []);
        $questions = $this->mergeFallback($defaults['questions'], is_array($settings['questions'] ?? null) ? $settings['questions'] : []);
        $paper = is_array($input['paper'] ?? null) ? $input['paper'] : [];
        $sections = is_array($input['sections'] ?? null) ? $input['sections'] : [];
        $images = is_array($input['images'] ?? null) ? $input['images'] : [];
        $imageFiles = $this->canvasImageFiles($images);
        $values = $this->paperValues($paper, $sections, $bodyPages);
        $coverValues = $values;
        unset($coverValues['page'], $coverValues['total_pages']);
        $coverElements = is_array($settings['cover']['elements'] ?? null) ? $settings['cover']['elements'] : [];
        $innerElements = is_array($settings['inner']['elements'] ?? null) ? $settings['inner']['elements'] : [];
        $fontPackage = match ($page['font']) {
            'helvetica' => '\\renewcommand{\\familydefault}{\\sfdefault}',
            'times', 'palatino', 'computer-modern', 'lmodern' => '\\renewcommand{\\familydefault}{\\rmdefault}',
            default => '',
        };
        $fontPackages = $this->canvasFontPackages($page['font'], $coverElements, $innerElements);
        $listingsPackage = $this->containsCodeBlocks($sections) ? "\\usepackage{listings}\n" : '';
        $listingsSetup = $listingsPackage === ''
            ? ''
            : '\\lstset{basicstyle=\\ttfamily\\small,frame=single,breaklines=true,columns=fixed,keepspaces=true,showstringspaces=false,upquote=true}';
        $margin = $page['margins'];
        $source = <<<'TEX'
\documentclass[{{FONT_SIZE}}pt,a4paper]{article}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{textcomp}
\usepackage{amsmath}
{{FONT_PACKAGES}}
\usepackage[a4paper,left={{LEFT}}cm,right={{RIGHT}}cm,top={{TOP}}cm,bottom={{BOTTOM}}cm,headheight=15pt,headsep=0.8cm,footskip=1cm]{geometry}
\usepackage{graphicx}
\usepackage{xcolor}
\usepackage{eso-pic}
\usepackage{enumitem}
{{LISTINGS_PACKAGE}}
\usepackage{needspace}
\usepackage{lastpage}
{{LISTINGS_SETUP}}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0pt}
\linespread{ {{LINE_SPACING}} }
\input{components.tex}
{{FONT_PACKAGE}}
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
\newcommand{\TotalMarks}{ {{TOTAL_MARKS}} }
\begin{document}
\pagestyle{empty}
\thispagestyle{empty}
\pagenumbering{gobble}
\hyphenpenalty=10000
\exhyphenpenalty=10000
{{COVER}}
\rule{0pt}{1pt}
\clearpage
\pagenumbering{arabic}
{{INNER}}
{{BODY}}
\EndOfQuestions
\end{document}
TEX;

        $body = $this->canvasBody($sections, $questions, (bool) ($paper['answer_in_space'] ?? true), $page['answerSpacePerMark']);
        $replacements = [
            '{{FONT_SIZE}}' => $this->number($page['fontSize']),
            '{{FONT_PACKAGE}}' => $fontPackage,
            '{{FONT_PACKAGES}}' => $fontPackages,
            '{{LISTINGS_PACKAGE}}' => $listingsPackage,
            '{{LISTINGS_SETUP}}' => $listingsSetup,
            '{{LEFT}}' => $this->number($margin['left']),
            '{{RIGHT}}' => $this->number($margin['right']),
            '{{TOP}}' => $this->number($margin['top']),
            '{{BOTTOM}}' => $this->number($margin['bottom']),
            '{{LINE_SPACING}}' => $this->number($page['lineSpacing']),
            '{{COURSE_CODE}}' => $this->htmlToLatex->plain($values['course_code']),
            '{{COURSE_NAME}}' => $this->htmlToLatex->plain($values['course_name']),
            '{{EXAM_TYPE}}' => $this->htmlToLatex->plain($values['exam_type']),
            '{{SEMESTER_NAME}}' => $this->htmlToLatex->plain($values['semester_name']),
            '{{SESSION}}' => $this->htmlToLatex->plain($values['session']),
            '{{EXAM_DATE}}' => $this->htmlToLatex->plain($values['exam_date']),
            '{{EXAM_TIME}}' => $this->htmlToLatex->plain($values['exam_time']),
            '{{VENUE}}' => $this->htmlToLatex->plain($values['venue']),
            '{{QUESTION_COUNT}}' => (string) $values['question_count'],
            '{{QUESTION_COUNT_WORDS}}' => $values['question_count_words'],
            '{{PAGE_COUNT}}' => (string) $values['page_count'],
            '{{PAGE_COUNT_WORDS}}' => $values['page_count_words'],
            '{{TOTAL_MARKS}}' => $this->number($this->totalMarks($sections)),
            '{{COVER}}' => $this->canvasRenderer->render(
                $coverElements,
                $coverValues,
                $imageFiles,
                (bool) ($input['debugGrid'] ?? false),
            ),
            '{{INNER}}' => $this->canvasRenderer->render($innerElements, $values, $imageFiles, false, true),
            '{{BODY}}' => $body,
        ];

        return strtr($source, $replacements);
    }

    private function canvasFontPackages(string $pageFont, array $coverElements, array $innerElements): string
    {
        $available = [
            'times' => '\\usepackage{mathptmx}',
            'helvetica' => '\\usepackage[scaled=0.92]{helvet}',
            'palatino' => '\\usepackage{mathpazo}',
            'courier' => '\\usepackage{courier}',
            'lmodern' => '\\usepackage{lmodern}',
        ];
        $used = [$pageFont => true];
        foreach (array_merge($coverElements, $innerElements) as $element) {
            if (($element['type'] ?? null) === 'text' && isset($element['font'])) {
                $used[(string) $element['font']] = true;
            }
        }

        $packages = [];
        foreach (array_keys($used) as $font) {
            if (isset($available[$font])) {
                $packages[$font] = $available[$font];
            }
        }

        return implode("\n", $packages);
    }

    private function containsCodeBlocks(array $sections): bool
    {
        foreach ($sections as $section) {
            if (is_string($section['instruction'] ?? null) && preg_match('/<pre\b/i', $section['instruction'])) {
                return true;
            }
            foreach (($section['questions'] ?? []) as $question) {
                $texts = array_merge(
                    [$question['stem_html'] ?? '', $question['answer_html'] ?? ''],
                    is_array($question['choices_html'] ?? null) ? $question['choices_html'] : [],
                );
                foreach (($question['parts'] ?? []) as $part) {
                    $texts[] = $part['html'] ?? '';
                    $texts[] = $part['answer_html'] ?? '';
                }
                foreach ($texts as $text) {
                    if (is_string($text) && preg_match('/<pre\b/i', $text)) {
                        return true;
                    }
                }
            }
        }

        return false;
    }

    private function paperValues(array $paper, array $sections, ?int $bodyPages): array
    {
        $questionCount = array_sum(array_map(
            static fn (array $section): int => count($section['questions'] ?? []),
            $sections,
        ));
        $pages = $bodyPages ?? 0;
        $courseName = (string) ($paper['course_name'] ?? '');

        return [
            'course_code' => (string) ($paper['course_code'] ?? ''),
            'course_name' => $courseName,
            'course_name_upper' => mb_strtoupper($courseName),
            'exam_type' => (string) ($paper['exam_type'] ?? ''),
            'semester_name' => (string) ($paper['semester_name'] ?? ''),
            'session' => (string) ($paper['session'] ?? ''),
            'exam_date' => (string) ($paper['exam_date'] ?? ''),
            'exam_time' => (string) ($paper['exam_time'] ?? ''),
            'venue' => (string) ($paper['venue'] ?? ''),
            'question_count' => $questionCount,
            'question_count_words' => NumberWords::toWords($questionCount),
            'page_count' => $pages,
            'page_count_words' => NumberWords::toWords($pages),
            'page' => '\\thepage',
            'total_pages' => $pages,
            'title' => (string) ($paper['title'] ?? ''),
        ];
    }

    private function canvasBody(array $sections, array $questions, bool $answerInSpace, float $answerSpacePerMark): string
    {
        $body = [];
        foreach ($sections as $sectionIndex => $section) {
            if ($sectionIndex > 0) {
                $body[] = '\\clearpage';
            }
            $questionNumber = 0;
            $title = $this->htmlToLatex->plain((string) ($section['title'] ?? ''));
            $sectionMarks = $this->sectionMarks($section);
            $body[] = '\\par\\bigskip{\\bfseries '.$title.' ('.$this->number($sectionMarks).' MARKS)\\par}';
            $instruction = trim((string) ($section['instruction'] ?? ''));
            if ($instruction !== '') {
                $body[] = '\\noindent\\textbf{INSTRUCTION:} '.$this->htmlToLatex->convert($instruction).'\\par\\medskip';
            }

            foreach (($section['questions'] ?? []) as $question) {
                $questionNumber++;
                $body[] = '% Q'.$questionNumber;
                $choices = $question['choices_html'] ?? [];
                $parts = $question['parts'] ?? [];
                $numberLabel = ($questions['numberStyle'] ?? 'dot') === 'paren'
                    ? '('.$questionNumber.')'
                    : $questionNumber.'.';
                $questionSpace = 0;
                if ($answerInSpace && $choices === []) {
                    $questionSpace = $parts === []
                        ? ($this->resolveAnswerSpace($question, $answerSpacePerMark, $questions) ?? 0)
                        : ($this->resolveAnswerSpace($parts[0], $answerSpacePerMark, $questions) ?? 0);
                }
                $body[] = '\\CanvasQuestionStart['.$this->number($questionSpace).'cm]{'.$numberLabel.'}{'
                    .$this->number($questions['spaceBeforeQuestionMm']).'}{'
                    .$this->number($questions['questionNumberGapMm']).'}';
                $body[] = $this->htmlToLatex->convert((string) ($question['stem_html'] ?? ''));
                if ($choices !== []) {
                    $body[] = '\\begin{enumerate}[label=\\Alph*.,leftmargin=1cm,itemsep=0.3ex,topsep=0.5ex]';
                    foreach ($choices as $choice) {
                        $body[] = '\\item '.$this->htmlToLatex->convert((string) $choice);
                    }
                    $body[] = '\\end{enumerate}';
                }
                if (($question['marks'] ?? null) !== null && empty($question['parts']) && $choices === []) {
                    $body[] = '\\CanvasQuestionMarks{'.$this->markLabel($question['marks']).'}';
                }
                if ($choices === [] && $parts === []) {
                    $this->appendAnswer($body, $question, $answerInSpace, $answerSpacePerMark, $questions);
                }

                foreach ($parts as $partIndex => $part) {
                    $partLabel = chr(97 + $partIndex);
                    $partLabel = ($questions['partStyle'] ?? 'paren') === 'wrapped'
                        ? '('.$partLabel.')'
                        : $partLabel.')';
                    $partSpace = $answerInSpace
                        ? ($this->resolveAnswerSpace($part, $answerSpacePerMark, $questions) ?? 0)
                        : 0;
                    $body[] = '\\CanvasPartStart['.$this->number($partSpace).'cm]{'.$partLabel.'}{'
                        .$this->number($questions['spaceBeforePartMm']).'}{'
                        .$this->number($questions['questionNumberGapMm']).'}';
                    $body[] = $this->htmlToLatex->convert((string) ($part['html'] ?? ''));
                    if (($part['marks'] ?? null) !== null) {
                        $body[] = '\\CanvasQuestionMarks{'.$this->markLabel($part['marks']).'}';
                    }
                    $this->appendAnswer($body, $part, $answerInSpace, $answerSpacePerMark, $questions);
                }
            }
        }

        return implode("\n", $body);
    }

    private function appendAnswer(array &$body, array $item, bool $answerInSpace, float $answerSpacePerMark, array $questionSettings): void
    {
        $answer = trim((string) ($item['answer_html'] ?? ''));
        if ($answer !== '') {
            $body[] = $this->htmlToLatex->convert($answer);
        }
        if (! $answerInSpace) {
            return;
        }

        $space = $this->resolveAnswerSpace($item, $answerSpacePerMark, $questionSettings);
        if ($space !== null) {
            if ($space > 0) {
                $body[] = '\\CanvasAnswerSpace{'.$this->number($space).'}';
            }
        }
    }

    private function resolveAnswerSpace(array $item, float $answerSpacePerMark, array $questionSettings): ?float
    {
        $space = $item['space_cm'] ?? null;
        if ($space !== null) {
            if (! is_numeric($space) || (float) $space < 0) {
                throw new RuntimeException('Answer space must be a non-negative number of centimetres.');
            }

            return (float) $space;
        }
        if (! isset($item['marks']) || ! is_numeric($item['marks'])) {
            return null;
        }

        return max(
            (float) ($questionSettings['minAnswerSpaceCm'] ?? 0),
            (float) $item['marks'] * $answerSpacePerMark,
        );
    }

    private function sectionMarks(array $section): float
    {
        $marks = 0.0;
        foreach (($section['questions'] ?? []) as $question) {
            if (! empty($question['parts'])) {
                foreach ($question['parts'] as $part) {
                    $marks += (float) ($part['marks'] ?? 0);
                }
            } else {
                $marks += (float) ($question['marks'] ?? 0);
            }
        }

        return $marks;
    }

    private function totalMarks(array $sections): float
    {
        return array_sum(array_map(fn (array $section): float => $this->sectionMarks($section), $sections));
    }

    private function markLabel(int|float|string $marks): string
    {
        $value = rtrim(rtrim(number_format((float) $marks, 1, '.', ''), '0'), '.');

        return '('.$value.' '.((float) $marks === 1.0 ? 'mark' : 'marks').')';
    }

    /**
     * @return array<string,string>
     */
    private function canvasImageFiles(array $images): array
    {
        $files = [];
        foreach ($images as $assetId => $image) {
            $extension = strtolower((string) ($image['ext'] ?? ''));
            if (! in_array($extension, ['png', 'jpg', 'jpeg'], true)) {
                throw new RuntimeException("Canvas image asset {$assetId} has an unsupported extension.");
            }
            $files[(string) $assetId] = 'img'.(count($files) + 1).'.'.$extension;
        }

        return $files;
    }

    private function cover(array $settings, array $values, ?string $logoFilename): string
    {
        $cover = $settings['cover'];
        $blocks = $cover['blocks'] ?? [];
        $parts = ["\\makeatletter\n\\setlength{\\fboxsep}{\\z@}\n\\setlength{\\fboxrule}{1.5pt}\n\\makeatother"];
        $inside = [];
        $afterFrame = [];

        foreach ($blocks as $block) {
            if (! ($block['enabled'] ?? false)) {
                continue;
            }
            $id = $block['id'];
            if ($id === 'topBanner') {
                $bannerText = $this->replaceTokens($cover['topBannerText'], $values);
                $courseCode = $values['course_code'];
                $banner = $courseCode !== '' && str_starts_with($bannerText, $courseCode)
                    ? '\\makebox[\\textwidth][c]{\\makebox[\\eqmscoverwidth][l]{\\rlap{\\LARGE\\bfseries '.$this->richText($courseCode).'}\\makebox[\\eqmscoverwidth][c]{\\LARGE\\bfseries '.$this->richText(trim(substr($bannerText, strlen($courseCode)))).'}}}'
                    : '\\makebox[\\textwidth][c]{\\makebox[\\eqmscoverwidth][c]{\\LARGE\\bfseries '.$this->richText($bannerText).'}}';
                $parts[] = $this->coverMargins($banner, $block);
                continue;
            }
            if ($id === 'bottomBanner') {
                $afterFrame[] = $this->coverMargins('\\par\\vspace{3mm}{\\centering\\LARGE\\bfseries '.$this->richText($this->replaceTokens($cover['bottomBannerText'], $values)).'\\par}', $block);
                continue;
            }
            $content = match ($id) {
                'logo' => $this->coverLogo($logoFilename, (float) ($block['logoHeightCm'] ?? 2.2)),
                'titleLines' => $this->coverTitleLines($cover['titleLinesText'], $values, $block),
                'infoTable' => '\\CoverBand{'.$this->coverAlignment($block).$this->coverBold($block).'\\begin{tabular}{@{}l@{\\hspace{3mm}}c@{\\hspace{3mm}}l@{}}'.implode('', array_map(fn (array $row): string => '\\textbf{'.$this->richText($this->replaceTokens($row['label'], $values)).'} & : & '.$this->richText($this->replaceTokens($row['value'], $values)).' \\\\', $cover['infoTableRows'])).'\\end{tabular}}',
                'instructions' => '\\CoverBand{\\vspace{1mm}'.$this->coverAlignment($block).$this->coverBold($block).'\\textbf{INSTRUCTIONS :}\\par\\vspace{3mm}\\begin{enumerate}[leftmargin=8mm,itemsep=2mm,parsep=0pt,topsep=1mm]'.implode('', array_map(fn (string $instruction): string => '\\item '.$this->richText($this->replaceTokens($instruction, $values)), $settings['instructions'])).'\\end{enumerate}\\vspace{10mm}}',
                'candidateBlock' => $this->coverCandidateBlock($cover['candidateBlockFields']),
                'notice' => $this->coverNotice($cover['noticeText'], $values, $block),
                default => $this->coverTextBlock($id, $cover, $values, $block),
            };
            if ($content !== '') {
                $inside[] = $this->coverMargins($content, $block);
            }
        }

        $parts[] = '\\makebox[\\textwidth][c]{\\CoverFrame{\\parbox{\\eqmscoverwidth}{%'."\n".implode("\n", $inside).'}}}';
        $parts = array_merge($parts, $afterFrame);

        return implode("\n", $parts);
    }

    private function coverTextBlock(string $id, array $cover, array $values, array $block): string
    {
        $text = $id === 'topBanner' ? $this->replaceTokens($cover['topBannerText'], $values) : $this->replaceTokens($cover['bottomBannerText'], $values);
        return '\\CoverBand{'.$this->coverAlignment($block).'\\fontsize{'.($block['fontSize'] ?? 12).'pt}{'.(($block['fontSize'] ?? 12) + 3).'pt}\\selectfont'.$this->coverBold($block).$this->richText($text).'}';
    }

    private function coverTitleLines(array $lines, array $values, array $block): string
    {
        $renderedLines = [];
        foreach ($lines as $line) {
            $line = $this->replaceTokens((string) $line, $values);
            if (trim($line) === '') {
                continue;
            }
            $renderedLines[] = $this->richText($line);
        }

        if ($renderedLines === []) {
            return '';
        }

        return '\\CoverBand{'.$this->coverAlignment($block).'\\fontsize{'.($block['fontSize'] ?? 14).'pt}{'.(($block['fontSize'] ?? 14) + 3).'pt}\\selectfont'.$this->coverBold($block).' '.implode('\\\\ ', $renderedLines).'}';
    }

    private function coverLogo(?string $logoFilename, float $height): string
    {
        $logo = $logoFilename === null
            ? '\\fbox{\\parbox[c]['.$this->number($height).'cm][c]{5cm}{\\centering\\bfseries LOGO PLACEHOLDER}}'
            : '\\includegraphics[width=5cm,height='.$this->number($height).'cm,keepaspectratio]{'.$this->escape($logoFilename).'}';

        return '\\CoverBand{\\centering '.$logo.'}';
    }

    private function coverCandidateBlock(array $candidate): string
    {
        $rows = [];
        if ($candidate['matricNo']) {
            $rows[] = '\\textbf{MATRIC NO.:}\\ \\makebox[8cm][l]{\\raisebox{-2mm}{\\underline{\\hspace{8cm}}}}\\hspace{0.5cm}\\raisebox{-2mm}{'.implode('', array_fill(0, 6, '\\CandidateBox{0.7cm}')).'}\\par\\makebox[13cm][c]{\\textbf{(in words)}}\\hspace{0.5cm}\\makebox[-1cm][c]{\\textbf{(in numbers)}}\\par\\vspace{3mm}';
        }
        if ($candidate['icNo']) {
            $rows[] = '\\textbf{IDENTIFICATION CARD NO.:}\\ \\hspace{0.7cm}'.implode('', array_fill(0, 6, '\\CandidateBox{0.7cm}')).'\\ \\ '.implode('', array_fill(0, 2, '\\CandidateBox{0.7cm}')).'\\ \\ '.implode('', array_fill(0, 4, '\\CandidateBox{0.7cm}')).'\\par\\vspace{3mm}';
        }
        if ($candidate['lecturerName']) {
            $rows[] = '\\textbf{LECTURER NAME:}\\ \\raisebox{-2mm}{\\underline{\\hspace{10cm}}}\\par\\vspace{3mm}';
        }
        if ($candidate['group'] || $candidate['tableNo']) {
            $rows[] = '\\makebox[13.6cm][l]{'.($candidate['group'] ? '\\textbf{GROUP:}\\ \\hspace{1cm}\\CandidateBox{1.2cm}' : '').'\\hfill'.($candidate['tableNo'] ? '\\textbf{TABLE NO.:}\\ '.str_repeat('\\CandidateBox{0.7cm}', 4) : '').'}';
        }

        return $rows === [] ? '' : '\\CoverBand{\\begin{minipage}{\\linewidth}'.implode('', $rows).'\\end{minipage}}';
    }

    private function coverNotice(string $text, array $values, array $block): string
    {
        $notice = $this->replaceTokens($text, $values);
        $rendered = trim($notice) === 'DO NOT OPEN THIS EXAMINATION PAPER UNTIL INSTRUCTED'
            ? '\\CoverNotice{DO NOT OPEN THIS EXAMINATION PAPER UNTIL}{INSTRUCTED}'
            : $this->coverAlignment($block).'\\fontsize{'.($block['fontSize'] ?? 14).'pt}{'.(($block['fontSize'] ?? 14) + 3).'pt}\\selectfont'.$this->coverBold($block).$this->richText($notice);

        return '\\CoverLastBand{'.$rendered.'}';
    }

    private function coverAlignment(array $block): string
    {
        return match ($block['alignment'] ?? 'left') {
            'center' => '\\centering ',
            'right' => '\\raggedleft ',
            default => '',
        };
    }

    private function coverBold(array $block): string
    {
        return ($block['bold'] ?? false) ? '\\bfseries ' : '';
    }

    private function coverMargins(string $content, array $block): string
    {
        $before = $this->number((float) ($block['marginTopCm'] ?? 0));
        $after = $this->number((float) ($block['marginBottomCm'] ?? 0));
        $wrapped = ($block['border'] ?? false) ? '\\fbox{\\begin{minipage}{\\dimexpr\\eqmscoverwidth-2\\fboxsep-2\\fboxrule\\relax}'.$content.'\\end{minipage}}' : $content;

        return '\\vspace{'.$before.'cm}'.$wrapped.'\\vspace{'.$after.'cm}';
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
            $questionNumber = 0;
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
                $questionNumber++;
                $label = $questionNumber;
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
                $questionStartSpace = $parts === [] ? $answerSpace : $this->partAnswerSpace(
                    $parts[0],
                    $minimumAnswerSpace,
                    $answerSpacePerMark,
                );
                if (! (bool) ($values['answer_in_space'] ?? true)) {
                    $answerSpace = 0;
                    $questionStartSpace = 0;
                }
                $output[] = '\\QuestionStart{'.$label.'}{'.$this->number($settings['questions']['spaceBeforeQuestionMm']).'}{'
                    .$keep.'}{'.$this->number($questionStartSpace).'}';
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
                    $partSpace = (bool) ($values['answer_in_space'] ?? true)
                        ? $this->partAnswerSpace($part, $minimumAnswerSpace, $answerSpacePerMark)
                        : 0;
                    $output[] = '\\PartStart{'.$this->escape($partLabel).'}{'
                        .$this->number($settings['questions']['spaceBeforePartMm']).'}{'
                        .$this->number($partSpace).'}';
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

    private function partAnswerSpace(array $part, float $minimumAnswerSpace, float $answerSpacePerMark): float
    {
        return isset($part['answerSpaceCm'])
            ? (float) $part['answerSpaceCm']
            : max($minimumAnswerSpace, (float) $part['marks'] * $answerSpacePerMark);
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
