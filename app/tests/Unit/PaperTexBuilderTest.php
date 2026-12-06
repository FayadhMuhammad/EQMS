<?php

namespace Tests\Unit;

use App\Services\PaperTexBuilder;
use App\Services\TemplateLayoutSettings;
use App\Services\TemplateStarter;
use App\Services\TemplateService;
use Tests\TestCase;

class PaperTexBuilderTest extends TestCase
{
    public function test_it_builds_saved_paper_values_and_question_parts_in_the_uum_template_layout(): void
    {
        $settings = app(TemplateLayoutSettings::class)->defaults();
        $settings['questions']['minAnswerSpaceCm'] = 2;
        $input = app(TemplateService::class)->mapToPaperTexInput(
            $settings,
            ['code' => 'CSCI 204', 'name' => 'Programming Foundations'],
            [
                'title' => 'CSCI 204 FINAL EXAMINATION',
                'examType' => 'FINAL EXAMINATION',
                'semesterName' => 'FIRST SEMESTER',
                'session' => '2026/2027',
                'examDate' => '14 OCTOBER 2026',
                'examTime' => '2.30 P.M. - 5.00 P.M. (2 1/2 HOURS)',
                'venue' => 'EXAMINATION HALL',
                'answerInSpace' => true,
            ],
            [[
                'title' => 'Section A',
                'instructions' => 'Answer all questions.',
                'questions' => [[
                    'number' => 1,
                    'stemLatex' => 'Explain \\textbf{encapsulation}.',
                    'marks' => 5.5,
                    'choices' => [
                        'The statement is \\textbf{correct} and not associated with an animal.',
                        'The statement is incorrect.',
                    ],
                    'parts' => [
                        ['label' => 'a', 'stemLatex' => 'Define the term.', 'marks' => 2.5, 'answerSpaceCm' => 1.25],
                        ['label' => 'b', 'stemLatex' => 'Give one example.', 'marks' => 3],
                    ],
                ]],
            ]],
            null,
        );

        $tex = app(PaperTexBuilder::class)->build($input, 2);

        $this->assertStringContainsString('CSCI 204', $tex);
        $this->assertStringContainsString('2.30 P.M. - 5.00 P.M. (2 1/2 HOURS)', $tex);
        $this->assertStringContainsString('5.5 MARKS', $tex);
        $this->assertStringContainsString('Explain \\textbf{encapsulation}.', $tex);
        $this->assertStringContainsString('\\begin{enumerate}[label=\\Alph*.,leftmargin=1cm,itemsep=0.3ex,topsep=0.5ex]', $tex);
        $this->assertStringContainsString('\\item The statement is \\textbf{correct} and not associated with an animal.', $tex);
        $this->assertStringContainsString('\\QuestionTextEnd', $tex);
        $this->assertStringContainsString('\\EndOfQuestions', $tex);
        $this->assertStringContainsString('\\PartTextEnd', $tex);
        $this->assertStringContainsString('\\PartStart{a)}{2}{1.25}', $tex);
        $this->assertStringContainsString('\\PartStart{b)}{2}{7.5}', $tex);
        $this->assertStringContainsString('\\AnswerBlank{1.25}', $tex);
        $this->assertStringContainsString('\\AnswerBlank{7.5}', $tex);
        $this->assertStringContainsString('\\QuestionMarks{2.5 marks}', $tex);
        $this->assertStringContainsString('\\QuestionMarks{3 marks}', $tex);
        $this->assertStringContainsString(
            '\\CoverBand{\\vspace{1mm}\\textbf{INSTRUCTIONS :}\\par\\vspace{3mm}',
            $tex,
        );
        $this->assertStringContainsString(
            "{%\n\\vspace{0cm}\\CoverBand{\\centering",
            $tex,
        );
        $this->assertStringContainsString(
            '\\begin{enumerate}[leftmargin=8mm,itemsep=2mm,parsep=0pt,topsep=1mm]',
            $tex,
        );
        $this->assertStringContainsString('LOGO PLACEHOLDER', $tex);
    }

    public function test_question_number_uses_compact_spacing_before_question_text(): void
    {
        $components = file_get_contents(resource_path('latex/components.tex'));

        $this->assertIsString($components);
        $this->assertStringContainsString('\\noindent#1\\hspace{0.35em}', $components);
        $this->assertStringNotContainsString('\\noindent#1\\quad', $components);
    }

    public function test_it_omits_answer_spaces_when_the_lecturer_turns_them_off(): void
    {
        $settings = app(TemplateLayoutSettings::class)->defaults();
        $input = app(TemplateService::class)->mapToPaperTexInput(
            $settings,
            ['code' => 'CSCI 204', 'name' => 'Programming Foundations'],
            ['examType' => 'TEST', 'answerInSpace' => false],
            [[
                'title' => 'Section A',
                'questions' => [[
                    'number' => 1,
                    'stem' => 'A short question.',
                    'marks' => 2,
                    'parts' => [],
                ]],
            ]],
            null,
        );

        $tex = app(PaperTexBuilder::class)->build($input);

        $this->assertStringNotContainsString('\\AnswerBlank{', $tex);
    }

    public function test_canvas_starter_cover_matches_the_reference_and_keeps_legacy_banner_separated(): void
    {
        $layoutSettings = app(TemplateLayoutSettings::class);
        $starter = app(TemplateStarter::class)->settings($layoutSettings);
        $elements = collect($layoutSettings->normalize($starter)['cover']['elements'])
            ->keyBy('id');

        $this->assertEquals(
            [20.8, 33.5, 168.4, 230],
            [
                $elements['cover-frame']['x'],
                $elements['cover-frame']['y'],
                $elements['cover-frame']['w'],
                $elements['cover-frame']['h'],
            ],
        );
        $this->assertEquals(2.1, $starter['page']['margins']['left']);
        $this->assertEquals(2.1, $starter['page']['margins']['right']);
        $this->assertEquals(
            [61, 77.5, 107.5, 180, 233.5],
            collect($elements)
                ->filter(fn (array $element): bool => str_starts_with($element['id'], 'cover-divider-'))
                ->pluck('y')
                ->all(),
        );
        $this->assertSame('{course_code}', $elements['cover-top-banner']['content']);
        $this->assertSame('CONFIDENTIAL', $elements['cover-top-confidential']['content']);
        $this->assertSame(
            "DO NOT OPEN THIS EXAMINATION PAPER UNTIL\nINSTRUCTED",
            $elements['cover-notice']['content'],
        );
        $this->assertEquals([266, 8, 18], [
            $elements['cover-bottom-banner']['y'],
            $elements['cover-bottom-banner']['h'],
            $elements['cover-bottom-banner']['size'],
        ]);
        $idBoxes = collect([
            $elements['cover-ic-boxes-first'],
            $elements['cover-ic-boxes-middle'],
            $elements['cover-ic-boxes-last'],
        ]);
        $this->assertSame([6, 2, 4], $idBoxes->pluck('count')->all());
        $this->assertEquals([87, 129, 145], $idBoxes->pluck('x')->all());
        $this->assertEquals([0, 0, 0], $idBoxes->pluck('gap')->all());
        $this->assertSame(6, $elements['cover-matric-boxes']['count']);
        $previewInput = app(TemplateService::class)->mapCanvasPreviewInput($starter, []);
        $this->assertSame('FIRST SEMESTER', $previewInput['paper']['semester_name']);

        $legacyCanvas = $starter;
        foreach ($legacyCanvas['cover']['elements'] as &$element) {
            if (($element['type'] ?? null) === 'boxes') {
                $element['gap'] = 1;
                $element['w'] = ($element['count'] * $element['cellW']) + ($element['count'] - 1);
            }
        }
        unset($element);
        $normalizedCanvas = $layoutSettings->normalize($legacyCanvas);
        $normalizedBoxes = collect($normalizedCanvas['cover']['elements'])
            ->where('type', 'boxes')
            ->values();
        $this->assertEquals([0, 0, 0, 0, 0], $normalizedBoxes->pluck('gap')->all());
        $this->assertEquals(
            $normalizedBoxes->map(fn (array $element): float => $element['count'] * $element['cellW'])->all(),
            $normalizedBoxes->pluck('w')->all(),
        );

        $legacy = $layoutSettings->defaults();
        $this->assertSame('{course_code}    CONFIDENTIAL', $legacy['cover']['topBannerText']);
        $legacy['cover']['topBannerText'] = '{course_code} CONFIDENTIAL';
        $normalized = $layoutSettings->normalize($legacy);
        $normalizedElements = collect($normalized['cover']['elements'])->keyBy('id');

        $this->assertSame('{course_code}', $normalizedElements['cover-top-banner']['content']);
        $this->assertSame('CONFIDENTIAL', $normalizedElements['cover-top-confidential']['content']);

        foreach ($normalized['inner']['elements'] as &$element) {
            if ($element['id'] === 'legacy-header-left') {
                $element['w'] = 160 / 3;
            } elseif ($element['id'] === 'legacy-footer-center') {
                $element['x'] = 25 + (160 / 3);
                $element['w'] = 160 / 3;
            }
        }
        unset($element);
        $validatedLegacyCanvas = $layoutSettings->normalize($normalized);
        $innerElements = collect($validatedLegacyCanvas['inner']['elements'])->keyBy('id');
        $this->assertEquals(160, $innerElements['legacy-header-left']['w']);
        $this->assertEquals(78.3, $innerElements['legacy-footer-center']['x']);
        $this->assertEquals(53.3, $innerElements['legacy-footer-center']['w']);
    }

    public function test_it_preserves_custom_confidential_positions_and_logo_alignment(): void
    {
        $layoutSettings = app(TemplateLayoutSettings::class);
        $settings = app(TemplateStarter::class)->settings($layoutSettings);
        foreach ($settings['cover']['elements'] as &$element) {
            if ($element['id'] === 'cover-top-confidential') {
                $element['x'] = 75;
            } elseif ($element['id'] === 'cover-logo') {
                $element = array_merge($element, ['x' => 84.5, 'y' => 35.3, 'w' => 49.1, 'h' => 26.2]);
            }
        }
        unset($element);

        $confidential = collect($layoutSettings->normalize($settings)['cover']['elements'])->keyBy('id');
        $topConfidential = $confidential['cover-top-confidential'];
        $bottomConfidential = $confidential['cover-bottom-banner'];
        $this->assertSame(75, $topConfidential['x']);
        $this->assertSame(23.5, $topConfidential['y']);
        $this->assertEqualsWithDelta(70, $topConfidential['w'], 0.001);
        $this->assertEqualsWithDelta(8, $topConfidential['h'], 0.001);
        $this->assertEqualsWithDelta(18, $topConfidential['size'], 0.001);
        $this->assertEqualsWithDelta(21.6, $topConfidential['lineHeight'], 0.001);
        $this->assertTrue($topConfidential['bold']);
        $this->assertSame('helvetica', $topConfidential['font']);
        $this->assertSame('center', $topConfidential['align']);
        $this->assertEqualsWithDelta(21, $bottomConfidential['x'], 0.001);
        $this->assertEqualsWithDelta(266, $bottomConfidential['y'], 0.001);
        $this->assertEqualsWithDelta(168, $bottomConfidential['w'], 0.001);
        $this->assertEqualsWithDelta(8, $bottomConfidential['h'], 0.001);
        $this->assertEqualsWithDelta(18, $bottomConfidential['size'], 0.001);
        $this->assertEqualsWithDelta(21.6, $bottomConfidential['lineHeight'], 0.001);
        $this->assertTrue($bottomConfidential['bold']);
        $this->assertSame('helvetica', $bottomConfidential['font']);
        $this->assertSame('center', $bottomConfidential['align']);
        $this->assertEquals(110, $topConfidential['x'] + ($topConfidential['w'] / 2));
        $this->assertEquals(105, $bottomConfidential['x'] + ($bottomConfidential['w'] / 2));
        $logo = $confidential['cover-logo'];
        $this->assertSame(84.5, $logo['x']);
        $this->assertSame(35.3, $logo['y']);
        $this->assertEqualsWithDelta(49.1, $logo['w'], 0.001);
        $this->assertEqualsWithDelta(26.2, $logo['h'], 0.001);
    }

    public function test_it_migrates_untouched_starter_geometry_to_balanced_page_edges(): void
    {
        $layoutSettings = app(TemplateLayoutSettings::class);
        $partiallyMigrated = app(TemplateStarter::class)->settings($layoutSettings);
        $partiallyMigrated['page']['margins']['left'] = 2.5;
        $this->assertEquals(2.1, $layoutSettings->normalize($partiallyMigrated)['page']['margins']['left']);

        $settings = app(TemplateStarter::class)->settings($layoutSettings);
        $settings['page']['margins']['left'] = 2.5;
        $legacyGeometry = [
            'cover-top-banner' => ['x' => 21, 'y' => 23, 'w' => 45, 'h' => 8],
            'cover-top-confidential' => ['x' => 70, 'y' => 23, 'w' => 70, 'h' => 8],
            'cover-frame' => ['x' => 20.8, 'y' => 33.5, 'w' => 173.8, 'h' => 235],
            'cover-title' => ['x' => 21, 'y' => 63, 'w' => 173, 'h' => 14],
            'cover-instructions' => ['x' => 27, 'y' => 122, 'w' => 164, 'h' => 56],
            'cover-notice' => ['x' => 21, 'y' => 240, 'w' => 173, 'h' => 19],
            'cover-bottom-banner' => ['x' => 21, 'y' => 280, 'w' => 173, 'h' => 10],
        ];
        $settings['cover']['elements'] = array_map(static function (array $element) use ($legacyGeometry): array {
            $id = $element['id'];
            if (isset($legacyGeometry[$id])) {
                return array_merge($element, $legacyGeometry[$id]);
            }
            if (preg_match('/\Acover-divider-(\d+)\z/', $id, $match)) {
                $dividerY = [1 => 61, 2 => 77.5, 3 => 107.5, 4 => 180, 5 => 233.5];
                $element = array_merge($element, ['x' => 20.8, 'w' => 173.8, 'h' => 1]);
                $element['y'] = $dividerY[(int) $match[1]];
            }

            return $element;
        }, $settings['cover']['elements']);

        $normalized = $layoutSettings->normalize($settings);
        $elements = collect($normalized['cover']['elements'])->keyBy('id');

        $this->assertEquals(2.1, $normalized['page']['margins']['left']);
        $this->assertEquals(2.1, $normalized['page']['margins']['right']);
        $this->assertEquals([20.8, 33.5, 168.4, 230], [
            $elements['cover-frame']['x'],
            $elements['cover-frame']['y'],
            $elements['cover-frame']['w'],
            $elements['cover-frame']['h'],
        ]);
        $this->assertEquals(23, $elements['cover-top-banner']['y']);
        $this->assertEquals(168.4, $elements['cover-divider-5']['w']);
        $this->assertEquals(266, $elements['cover-bottom-banner']['y']);
        $this->assertEquals(274, $elements['cover-bottom-banner']['y'] + $elements['cover-bottom-banner']['h']);

        $customSettings = $settings;
        foreach ($customSettings['cover']['elements'] as &$element) {
            if ($element['id'] === 'cover-frame') {
                $element['x'] = 21;
            }
        }
        unset($element);
        $customNormalized = $layoutSettings->normalize($customSettings);
        $customFrame = collect($customNormalized['cover']['elements'])->firstWhere('id', 'cover-frame');
        $this->assertEquals(2.5, $customNormalized['page']['margins']['left']);
        $this->assertEquals(21, $customFrame['x']);

        $legacy = $layoutSettings->defaults();
        $legacy['page']['margins']['left'] = 2.5;
        $this->assertEquals(2.1, $layoutSettings->normalize($legacy)['page']['margins']['left']);
    }

    public function test_it_renders_schema_three_canvas_papers_without_legacy_header_settings(): void
    {
        $settings = app(TemplateStarter::class)->settings(app(TemplateLayoutSettings::class));
        $settings['cover']['elements'] = array_values(array_filter(
            $settings['cover']['elements'],
            static fn (array $element): bool => ($element['type'] ?? null) !== 'image',
        ));
        $input = [
            'mode' => 'paper',
            'settings' => $settings,
            'paper' => [
                'course_code' => 'CSCI204',
                'course_name' => 'Programming Foundations',
                'exam_type' => 'FINAL EXAMINATION',
                'semester_name' => 'A261',
                'session' => '2026/2027',
                'exam_date' => '14 OCTOBER 2026',
                'exam_time' => '2.30 P.M.',
                'venue' => 'EXAMINATION HALL',
                'answer_in_space' => true,
                'title' => 'CSCI204 FINAL EXAMINATION',
            ],
            'sections' => [[
                'title' => 'SECTION A',
                'instruction' => 'Choose the correct answer.',
                'questions' => [[
                    'stem_html' => '<p>Which statement is correct?</p>',
                    'marks' => 2,
                    'choices_html' => ['<p>First option.</p>', '<p>Second option.</p>'],
                    'parts' => [],
                ]],
            ]],
            'images' => [],
        ];

        $tex = app(PaperTexBuilder::class)->build($input);

        $this->assertStringContainsString('CSCI204', $tex);
        $this->assertStringContainsString('\\usepackage{enumitem}', $tex);
        $this->assertStringContainsString('\\begin{enumerate}[label=\\Alph*.', $tex);
        $this->assertStringContainsString('\\item First option.', $tex);
        $this->assertStringContainsString('\\item Second option.', $tex);
        $this->assertStringNotContainsString('\\CanvasAnswerSpace{', $tex);
        $this->assertStringNotContainsString('\\CanvasQuestionMarks{', $tex);
        $this->assertStringContainsString('\\put(137.0,107.5){\\framebox(36.0,6.0){}}', $tex);
        $this->assertStringContainsString('\\put(87.0,93.0){\\framebox(39.0,4.5){}}', $tex);
        $this->assertStringContainsString('\\put(129.0,93.0){\\framebox(13.0,4.5){}}', $tex);
        $this->assertStringContainsString('\\put(145.0,93.0){\\framebox(26.0,4.5){}}', $tex);
        $this->assertStringContainsString('\\put(93.5,93.0){\\line(0,1){4.5}}', $tex);
    }

    public function test_canvas_question_spacing_and_number_styles_follow_template_settings(): void
    {
        $settings = app(TemplateStarter::class)->settings(app(TemplateLayoutSettings::class));
        $settings['questions']['spaceBeforeQuestionMm'] = 2.5;
        $settings['questions']['spaceBeforePartMm'] = 1.5;
        $settings['questions']['questionNumberGapMm'] = 1;
        $settings['questions']['numberStyle'] = 'paren';
        $settings['questions']['partStyle'] = 'wrapped';
        $settings['cover']['elements'] = array_values(array_filter(
            $settings['cover']['elements'],
            static fn (array $element): bool => ($element['type'] ?? null) !== 'image',
        ));
        $tex = app(PaperTexBuilder::class)->build([
            'mode' => 'paper',
            'settings' => $settings,
            'paper' => ['answer_in_space' => false],
            'sections' => [[
                'title' => 'Section A',
                'questions' => [[
                    'stem_html' => 'Explain the idea.',
                    'parts' => [['html' => 'Give an example.', 'marks' => 1]],
                ]],
            ]],
            'images' => [],
        ]);

        $this->assertStringContainsString('\\CanvasQuestionStart[0cm]{(1)}{2.5}{1}', $tex);
        $this->assertStringContainsString('\\CanvasPartStart[0cm]{(a)}{1.5}{1}', $tex);
    }

    public function test_canvas_question_number_gap_is_measured_after_the_label(): void
    {
        $components = file_get_contents(resource_path('latex/components.tex'));

        $this->assertIsString($components);
        $this->assertStringContainsString('\\settowidth{\\eqmsquestionlabelwidth}{#2}', $components);
        $this->assertStringContainsString('\\makebox[\\eqmsquestionlabelwidth][l]{#2}\\hspace{#4mm}', $components);
        $this->assertStringNotContainsString('\\makebox[6mm][l]{#2}', $components);
    }

    public function test_canvas_sections_start_on_new_pages_and_reset_question_numbering(): void
    {
        $settings = app(TemplateStarter::class)->settings(app(TemplateLayoutSettings::class));
        $settings['cover']['elements'] = array_values(array_filter(
            $settings['cover']['elements'],
            static fn (array $element): bool => ($element['type'] ?? null) !== 'image',
        ));
        $tex = app(PaperTexBuilder::class)->build([
            'mode' => 'paper',
            'settings' => $settings,
            'paper' => ['answer_in_space' => false],
            'sections' => [
                ['title' => 'SECTION A', 'questions' => [[
                    'stem_html' => 'First question.',
                    'marks' => 1,
                    'choices_html' => [],
                    'parts' => [],
                ]]],
                ['title' => 'SECTION B', 'questions' => [[
                    'stem_html' => 'Second question.',
                    'marks' => 1,
                    'choices_html' => [],
                    'parts' => [],
                ]]],
            ],
            'images' => [],
        ]);
        $body = substr($tex, strpos($tex, '\\pagenumbering{arabic}'));
        $sectionA = strpos($body, 'SECTION A');
        $sectionB = strpos($body, 'SECTION B');
        $sectionBreak = strpos($body, '\\clearpage', $sectionA);

        $this->assertNotFalse($sectionA);
        $this->assertNotFalse($sectionB);
        $this->assertNotFalse($sectionBreak);
        $this->assertLessThan($sectionB, $sectionBreak);
        $this->assertSame(2, substr_count($body, '\\CanvasQuestionStart[0cm]{1.}'));
    }

    public function test_canvas_part_questions_do_not_insert_a_parent_answer_gap_before_part_a(): void
    {
        $settings = app(TemplateStarter::class)->settings(app(TemplateLayoutSettings::class));
        $settings['cover']['elements'] = array_values(array_filter(
            $settings['cover']['elements'],
            static fn (array $element): bool => ($element['type'] ?? null) !== 'image',
        ));
        $tex = app(PaperTexBuilder::class)->build([
            'mode' => 'paper',
            'settings' => $settings,
            'paper' => ['answer_in_space' => true],
            'sections' => [[
                'title' => 'SECTION A',
                'questions' => [[
                    'stem_html' => 'Describe the system.',
                    'marks' => 4,
                    'space_cm' => 10,
                    'choices_html' => [],
                    'parts' => [[
                        'html' => 'Explain part a.',
                        'marks' => 3,
                        'space_cm' => 7.5,
                    ]],
                ]],
            ]],
            'images' => [],
        ]);
        $body = substr($tex, strpos($tex, 'SECTION A'));

        $this->assertStringContainsString('\\CanvasQuestionStart[7.5cm]{1.}', $body);
        $this->assertStringContainsString('\\CanvasPartStart[7.5cm]{a)}', $body);
        $this->assertStringNotContainsString('\\CanvasAnswerSpace{10}', $body);
        $this->assertSame(1, substr_count($body, '\\CanvasAnswerSpace{7.5}'));
    }

    public function test_legacy_course_code_and_name_header_is_widened_when_it_has_no_same_line_neighbor(): void
    {
        $settings = app(TemplateStarter::class)->settings(app(TemplateLayoutSettings::class));
        $settings['inner']['elements'][0] = array_merge($settings['inner']['elements'][0], [
            'id' => 'legacy-header-left',
            'x' => 25,
            'y' => 14,
            'w' => 53.3,
            'content' => '{course_code}  {course_name}',
        ]);

        $normalized = app(TemplateLayoutSettings::class)->normalize($settings);
        $header = collect($normalized['inner']['elements'])->firstWhere('id', 'legacy-header-left');

        $this->assertEquals(160, $header['w']);

        $settings['inner']['elements'][] = array_merge($settings['inner']['elements'][0], [
            'id' => 'legacy-header-center',
            'x' => 90,
            'content' => '{exam_type}',
        ]);
        $normalizedWithNeighbor = app(TemplateLayoutSettings::class)->normalize($settings);
        $headerWithNeighbor = collect($normalizedWithNeighbor['inner']['elements'])->firstWhere('id', 'legacy-header-left');

        $this->assertEquals(53.3, $headerWithNeighbor['w']);
    }

    public function test_it_keeps_multiple_choice_marks_in_the_total_but_hides_question_marks(): void
    {
        $settings = app(TemplateLayoutSettings::class)->defaults();
        $input = app(TemplateService::class)->mapToPaperTexInput(
            $settings,
            ['code' => 'CSCI 204', 'name' => 'Programming Foundations'],
            ['examType' => 'TEST', 'answerInSpace' => true],
            [[
                'title' => 'SECTION A',
                'questions' => [[
                    'number' => 1,
                    'stem' => 'Choose the correct answer.',
                    'marks' => 2,
                    'choices' => ['First option', 'Second option'],
                    'parts' => [],
                ]],
            ]],
            null,
        );

        $tex = app(PaperTexBuilder::class)->build($input);

        $this->assertStringContainsString('SECTION A (2 MARKS)', $tex);
        $this->assertStringNotContainsString('\\QuestionMarks{2 marks}', $tex);
        $this->assertStringNotContainsString('\\AnswerBlank{', $tex);
    }

    public function test_each_section_after_the_first_starts_on_a_new_page(): void
    {
        $settings = app(TemplateLayoutSettings::class)->defaults();
        $input = app(TemplateService::class)->mapToPaperTexInput(
            $settings,
            ['code' => 'CSCI 204', 'name' => 'Programming Foundations'],
            ['examType' => 'TEST', 'answerInSpace' => false],
            [
                ['title' => 'SECTION A', 'questions' => [[
                    'number' => 1,
                    'stem' => 'First section question.',
                    'marks' => 1,
                    'parts' => [],
                ]]],
                ['title' => 'SECTION B', 'questions' => [[
                    'number' => 2,
                    'stem' => 'Second section question.',
                    'marks' => 1,
                    'parts' => [],
                ]]],
                ['title' => 'SECTION C', 'questions' => [[
                    'number' => 3,
                    'stem' => 'Third section question.',
                    'marks' => 1,
                    'parts' => [],
                ]]],
            ],
            null,
        );

        $tex = app(PaperTexBuilder::class)->build($input);

        $body = substr($tex, strpos($tex, '\\pagenumbering{arabic}'));
        $this->assertSame(2, substr_count($body, '\\clearpage'));
        $this->assertLessThan(strpos($body, 'SECTION B'), strpos($body, '\\clearpage'));
        $this->assertLessThan(strpos($body, 'SECTION C'), strrpos($body, '\\clearpage'));
        $this->assertSame(3, substr_count($body, '\\QuestionStart{1.}'));
    }

    public function test_it_uses_the_uum_cover_frame_and_candidate_boxes(): void
    {
        $settings = app(TemplateLayoutSettings::class)->defaults();
        $input = app(TemplateService::class)->mapToPaperTexInput(
            $settings,
            ['code' => 'STIWK2124', 'name' => 'Web Engineering'],
            ['examType' => 'FINAL EXAMINATION', 'answerInSpace' => true],
            [[
                'title' => 'STRUCTURED QUESTIONS',
                'questions' => [[
                    'number' => 1,
                    'stem' => 'A sample question.',
                    'marks' => 8,
                    'parts' => [],
                ]],
            ]],
            null,
        );

        $tex = app(PaperTexBuilder::class)->build($input);
        $bannerPosition = strpos($tex, '\\rlap{\\LARGE\\bfseries STIWK2124}');
        $framePosition = strpos($tex, '\\CoverFrame{\\parbox{\\eqmscoverwidth}');

        $this->assertNotFalse($bannerPosition);
        $this->assertNotFalse($framePosition);
        $this->assertLessThan($framePosition, $bannerPosition);
        $this->assertStringContainsString('\\setlength{\\fboxrule}{1.5pt}', $tex);
        $this->assertStringContainsString('\\CoverFrame{', $tex);
        $this->assertStringContainsString('\\vspace{0cm}', $tex);
        $this->assertStringContainsString('\\parbox[c][2.2cm][c]{5cm}', $tex);
        $this->assertStringContainsString(
            '\\makebox[8cm][l]{\\raisebox{-2mm}{\\underline{\\hspace{8cm}}}}\\hspace{0.5cm}\\raisebox{-2mm}{\\CandidateBox{0.7cm}',
            $tex,
        );
        $this->assertStringContainsString('\\makebox[13cm][c]{\\textbf{(in words)}}', $tex);
        $this->assertStringContainsString(
            '\\textbf{LECTURER NAME:}\\ \\raisebox{-2mm}{\\underline{\\hspace{10cm}}}',
            $tex,
        );
        $this->assertStringContainsString(
            '\\textbf{IDENTIFICATION CARD NO.:}\\ \\hspace{0.7cm}\\CandidateBox{0.7cm}',
            $tex,
        );
        $this->assertStringContainsString('\\makebox[13.6cm][l]{', $tex);
        $this->assertSame(23, substr_count($tex, '\\CandidateBox{'));
        $this->assertStringContainsString('\\LARGE\\bfseries CONFIDENTIAL', $tex);
        $this->assertSame(2, substr_count($tex, '\\LARGE\\bfseries CONFIDENTIAL'));
        $this->assertStringContainsString('paperwidth-4cm', $tex);
        $this->assertStringContainsString('DO NOT OPEN THIS EXAMINATION PAPER UNTIL', $tex);
        $this->assertStringContainsString('INSTRUCTED', $tex);
        $this->assertStringContainsString('\\normalsize\\bfseries STRUCTURED QUESTIONS (8 MARKS)', $tex);
        $this->assertStringNotContainsString('\\section*{STRUCTURED QUESTIONS', $tex);
    }
}
