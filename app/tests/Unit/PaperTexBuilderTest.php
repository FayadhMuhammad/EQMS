<?php

namespace Tests\Unit;

use App\Services\PaperTexBuilder;
use App\Services\TemplateLayoutSettings;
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
        $this->assertStringContainsString('\\AnswerBlank{1.25}', $tex);
        $this->assertStringContainsString('\\AnswerBlank{7.5}', $tex);
        $this->assertStringContainsString('\\QuestionMarks{2.5 marks}', $tex);
        $this->assertStringContainsString('\\QuestionMarks{3 marks}', $tex);
        $this->assertStringContainsString(
            '\\CoverBand{\\vspace{1mm}\\textbf{INSTRUCTIONS :}\\par\\vspace{3mm}',
            $tex,
        );
        $this->assertStringContainsString(
            '\\begin{enumerate}[leftmargin=8mm,itemsep=2mm,parsep=0pt,topsep=1mm]',
            $tex,
        );
        $this->assertStringContainsString('LOGO PLACEHOLDER', $tex);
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
                ['title' => 'SECTION A', 'questions' => []],
                ['title' => 'SECTION B', 'questions' => []],
                ['title' => 'SECTION C', 'questions' => []],
            ],
            null,
        );

        $tex = app(PaperTexBuilder::class)->build($input);

        $body = substr($tex, strpos($tex, '\\pagenumbering{arabic}'));
        $this->assertSame(2, substr_count($body, '\\clearpage'));
        $this->assertLessThan(strpos($body, 'SECTION B'), strpos($body, '\\clearpage'));
        $this->assertLessThan(strpos($body, 'SECTION C'), strrpos($body, '\\clearpage'));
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
        $this->assertStringContainsString('\\vspace{2.5cm}', $tex);
        $this->assertStringContainsString('\\parbox[c][2cm][c]{5cm}', $tex);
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
        $this->assertStringContainsString('\\CoverNotice{DO NOT OPEN THIS EXAMINATION PAPER UNTIL}{INSTRUCTED}', $tex);
        $this->assertStringContainsString('\\normalsize\\bfseries STRUCTURED QUESTIONS (8 MARKS)', $tex);
        $this->assertStringNotContainsString('\\section*{STRUCTURED QUESTIONS', $tex);
    }
}
