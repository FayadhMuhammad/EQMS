<?php

namespace Tests\Unit;

use App\Services\TemplateLayoutSettings;
use App\Services\TemplatePreviewTexBuilder;
use Illuminate\Support\Facades\File;
use Illuminate\Validation\ValidationException;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class TemplatePreviewTexBuilderTest extends TestCase
{
    #[Test]
    public function it_applies_saved_layout_and_cover_settings_to_the_preview_tex(): void
    {
        $layoutSettings = new TemplateLayoutSettings;
        $settings = $layoutSettings->defaults();
        $settings['page']['margins']['left'] = 3;
        $settings['page']['font'] = 'times';
        $settings['page']['fontSize'] = 11;
        $settings['page']['lineSpacing'] = 1.2;
        $settings['page']['answerSpacePerMark'] = 1.25;
        $settings['header']['left'] = [
            [
                'field' => 'course_name',
                'style' => ['bold' => true, 'italic' => false, 'underline' => false, 'size' => 'normal'],
            ],
            [
                'field' => 'course_code',
                'style' => ['bold' => false, 'italic' => false, 'underline' => false, 'size' => 'normal'],
            ],
        ];
        $settings['cover']['logo'] = false;
        $settings['cover']['candidateBlock'] = false;
        $settings['instructions'] = ['Use {course_code} & check {question_count} items.'];

        $source = File::get(resource_path('latex/uum_exam_sample.tex'));
        $tex = (new TemplatePreviewTexBuilder($layoutSettings))->build($source, $settings);

        $this->assertStringContainsString('\\documentclass[11pt,a4paper]{article}', $tex);
        $this->assertStringContainsString('\\usepackage{mathptmx}', $tex);
        $this->assertStringContainsString('left=3cm,right=2.1cm,top=2.5cm,bottom=2.5cm', $tex);
        $this->assertStringContainsString('\\linespread{1.2}', $tex);
        $this->assertStringContainsString('\\fancyhead[L]{\\textbf{\\CourseName}\\quad \\CourseCode}', $tex);
        $this->assertStringContainsString('\\AnswerSpace{3.75cm}', $tex);
        $this->assertStringContainsString('\\item Use \\CourseCode \\& check \\QuestionCount items.', $tex);
        $this->assertStringNotContainsString('TEMPLATE-COVER-logo-BEGIN', $tex);
        $this->assertStringNotContainsString('TEMPLATE-COVER-candidateBlock-BEGIN', $tex);
        $this->assertStringContainsString('TEMPLATE-COVER-infoTable-BEGIN', $tex);

        $jpegSettings = $settings;
        $jpegSettings['cover']['logo'] = true;
        $jpegTex = (new TemplatePreviewTexBuilder($layoutSettings))->build($source, $jpegSettings, 'jpg');
        $this->assertStringContainsString('\\IfFileExists{uum_logo.jpg}', $jpegTex);
    }

    #[Test]
    public function it_rejects_unsupported_layout_values_instead_of_writing_them_to_latex(): void
    {
        $settings = (new TemplateLayoutSettings)->defaults();
        $settings['page']['font'] = '\\input{private-file}';

        $this->expectException(ValidationException::class);

        (new TemplatePreviewTexBuilder(new TemplateLayoutSettings))
            ->build(File::get(resource_path('latex/uum_exam_sample.tex')), $settings);
    }
}
