<?php

namespace Tests\Unit;

use App\Services\CanvasLatexRenderer;
use Tests\TestCase;

class CanvasLatexRendererTest extends TestCase
{
    public function test_box_preview_uses_the_canvas_element_height(): void
    {
        $latex = app(CanvasLatexRenderer::class)->render([[
            'id' => 'identification-card-boxes',
            'type' => 'boxes',
            'x' => 81.1,
            'y' => 198.8,
            'w' => 39,
            'h' => 8,
            'count' => 6,
            'cellW' => 6.5,
            'cellH' => 4.5,
            'gap' => 0,
            'strokeWidth' => 0.5,
        ]], []);

        $this->assertStringContainsString('\\put(81.1,90.2){\\framebox(39.0,8.0){}}', $latex);
        $this->assertStringContainsString('\\line(0,1){8.0}', $latex);
    }
}
