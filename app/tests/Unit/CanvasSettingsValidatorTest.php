<?php

namespace Tests\Unit;

use App\Services\CanvasSettingsValidator;
use App\Services\TemplateLayoutSettings;
use App\Services\TemplateStarter;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class CanvasSettingsValidatorTest extends TestCase
{
    public function test_it_accepts_the_current_default_canvas_settings(): void
    {
        $layoutSettings = app(TemplateLayoutSettings::class);
        $defaults = app(TemplateStarter::class)->settings($layoutSettings);

        $validated = app(CanvasSettingsValidator::class)->validate($defaults, $defaults);

        $this->assertSame(3, $validated['schema']);
        $this->assertSame($defaults['page'], $validated['page']);
    }

    public function test_it_rejects_untrusted_font_values_before_latex_generation(): void
    {
        $layoutSettings = app(TemplateLayoutSettings::class);
        $defaults = app(TemplateStarter::class)->settings($layoutSettings);
        $settings = $defaults;
        $settings['page']['font'] = '\\input{private-file}';

        $this->expectException(ValidationException::class);

        app(CanvasSettingsValidator::class)->validate($settings, $defaults);
    }
}
