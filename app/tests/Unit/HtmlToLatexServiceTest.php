<?php

namespace Tests\Unit;

use App\Services\HtmlToLatexService;
use Tests\TestCase;

class HtmlToLatexServiceTest extends TestCase
{
    public function test_it_preserves_spaces_around_inline_formatting_boundaries(): void
    {
        $latex = app(HtmlToLatexService::class)->convert(
            '<p><strong>NOT</strong> animal. The answer is <strong>correct</strong> and valid.</p>',
        );

        $this->assertSame(
            '\\textbf{NOT} animal. The answer is \\textbf{correct} and valid.',
            $latex,
        );
    }

    public function test_it_does_not_add_punctuation_to_saved_content(): void
    {
        $latex = app(HtmlToLatexService::class)->convert('<p>Use <em>exactly</em> this text</p>');

        $this->assertSame('Use \\textit{exactly} this text', $latex);
        $this->assertStringNotContainsString('.', $latex);
    }

    public function test_it_does_not_split_a_word_after_lowercase_formatting(): void
    {
        $latex = app(HtmlToLatexService::class)->convert('<p><strong>e</strong>mail</p>');

        $this->assertSame('\\textbf{e}mail', $latex);
    }

    public function test_it_separates_a_multi_character_formatted_word_from_adjacent_text(): void
    {
        $latex = app(HtmlToLatexService::class)->convert('<p>is<strong>correct</strong></p>');

        $this->assertSame('is \\textbf{correct}', $latex);
    }

    public function test_it_separates_a_bold_number_from_following_text(): void
    {
        $latex = app(HtmlToLatexService::class)->convert('<p>Explain <strong>2</strong>Reason for your answer?</p>');

        $this->assertSame('Explain \\textbf{2} Reason for your answer?', $latex);
    }

    public function test_it_separates_a_single_bold_letter_from_adjacent_text(): void
    {
        $latex = app(HtmlToLatexService::class)->convert('<p>Answer <strong>A</strong>Question</p>');

        $this->assertSame('Answer \\textbf{A} Question', $latex);
    }

    public function test_it_converts_selected_font_families_to_supported_latex_fonts(): void
    {
        $latex = app(HtmlToLatexService::class)->convert(
            '<p><span style="font-family: serif">Serif</span> '
            .'<span style="font-family: sans-serif">Sans</span> '
            .'<span style="font-family: monospace">Code</span></p>',
        );

        $this->assertSame('\\textrm{Serif} \\textsf{Sans} \\texttt{Code}', $latex);
    }
}
