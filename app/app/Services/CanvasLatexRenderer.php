<?php

namespace App\Services;

use InvalidArgumentException;

class CanvasLatexRenderer
{
    private const FONT_FAMILIES = [
        'times' => 'ptm',
        'helvetica' => 'phv',
        'palatino' => 'ppl',
        'courier' => 'pcr',
        'lmodern' => 'lmr',
    ];

    public function __construct(private readonly HtmlToLatexService $htmlToLatex) {}

    /**
     * @param  array<string,string>  $imageFiles  Asset id to safe filename in the compiler work directory.
     */
    public function render(array $elements, array $values, array $imageFiles = [], bool $grid = false, bool $everyPage = false): string
    {
        $commands = [];
        if ($grid) {
            $commands[] = '\\linethickness{0.1pt}\\color{gray!35}';
            for ($x = 0; $x <= 210; $x += 10) {
                $commands[] = '\\put('.$this->number($x).',0){\\line(0,1){297}}';
            }
            for ($y = 0; $y <= 290; $y += 10) {
                $commands[] = '\\put(0,'. $this->number(297 - $y).'){\\line(1,0){210}}';
            }
            $commands[] = '\\linethickness{0.4pt}\\color{red}';
            $commands[] = '\\put(0,148.5){\\line(1,0){210}}';
            $commands[] = '\\put(105,0){\\line(0,1){297}}';
        }

        foreach ($elements as $element) {
            if (! is_array($element) || ($element['hidden'] ?? false)) {
                continue;
            }
            $commands[] = $this->renderElement($element, $values, $imageFiles);
        }

        $picture = '\\AtPageLowerLeft{\\setlength{\\unitlength}{1mm}'.
            '\\begin{picture}(210,297)'."\n".
            implode("\n", $commands).
            "\n".'\\end{picture}}';
        $registration = $everyPage ? '\\AddToShipoutPictureBG{' : '\\AddToShipoutPictureBG*{';

        return $registration.$picture.'}';
    }

    private function renderElement(array $element, array $values, array $imageFiles): string
    {
        foreach (['x', 'y', 'w', 'h'] as $coordinate) {
            if (! isset($element[$coordinate]) || ! is_numeric($element[$coordinate])) {
                throw new InvalidArgumentException('Canvas element '.($element['id'] ?? '(unknown)')." is missing numeric {$coordinate}.");
            }
        }

        $x = (float) $element['x'];
        $y = (float) $element['y'];
        $w = (float) $element['w'];
        $h = (float) $element['h'];
        $lower = 297 - $y - $h;
        $id = (string) ($element['id'] ?? '(unknown)');

        return match ($element['type'] ?? null) {
            'text' => $this->text($element, $values, $x, $lower, $w, $h),
            'image' => $this->image($element, $imageFiles, $id, $x, $lower, $w, $h),
            'rect' => $this->rectangle($element, $x, $lower, $w, $h),
            'line' => $this->line($element, $x, $y, $w, $h),
            'boxes' => $this->boxes($element, $x, $lower, $h, $id),
            default => throw new InvalidArgumentException("Canvas element {$id} has an unsupported type."),
        };
    }

    private function text(array $element, array $values, float $x, float $lower, float $w, float $h): string
    {
        $id = (string) ($element['id'] ?? '(unknown)');
        $font = self::FONT_FAMILIES[$element['font'] ?? ''] ?? null;
        if ($font === null) {
            throw new InvalidArgumentException("Canvas text element {$id} has an unsupported font.");
        }
        $size = (float) ($element['size'] ?? 0);
        $lineHeight = (float) ($element['lineHeight'] ?? 0);
        if ($size < 6 || $size > 72 || $lineHeight <= 0) {
            throw new InvalidArgumentException("Canvas text element {$id} has an invalid font size or line height.");
        }
        $color = $this->color($element['color'] ?? null, $id);
        $alignment = match ($element['align'] ?? 'left') {
            'left' => '\\raggedright',
            'center' => '\\centering',
            'right' => '\\raggedleft',
            'justify' => '',
            default => throw new InvalidArgumentException("Canvas text element {$id} has an invalid alignment."),
        };
        $vertical = match ($element['valign'] ?? 'top') {
            'top' => 't',
            'middle' => 'c',
            'bottom' => 'b',
            default => throw new InvalidArgumentException("Canvas text element {$id} has an invalid vertical alignment."),
        };
        $content = $this->textContent((string) ($element['content'] ?? ''), $values);
        if ($element['bold'] ?? false) {
            $content = '\\textbf{'.$content.'}';
        }
        if ($element['italic'] ?? false) {
            $content = '\\textit{'.$content.'}';
        }
        if ($element['underline'] ?? false) {
            $content = '\\underline{'.$content.'}';
        }

        return '\\put('.$this->number($x).','.$this->number($lower).'){\\makebox('.
            $this->number($w).','.$this->number($h).')[t]{\\parbox[t]['.$this->number($h).
            'mm]['.$vertical.']{'.$this->number($w).'mm}{\\fontfamily{'.$font.'}\\fontsize{'.
            $this->number($size).'}{'.$this->number($lineHeight).'}\\selectfont\\color[HTML]{'.
            $color.'}'.$alignment.' '.$content.'}}}';
    }

    private function image(array $element, array $imageFiles, string $id, float $x, float $lower, float $w, float $h): string
    {
        $assetId = (string) ($element['assetId'] ?? '');
        $filename = $imageFiles[$assetId] ?? null;
        if (! is_string($filename) || ! preg_match('/\Aimg\d+\.(?:png|jpe?g)\z/i', $filename)) {
            throw new InvalidArgumentException("Canvas image element {$id} references a missing or invalid asset.");
        }

        return '\\put('.$this->number($x).','.$this->number($lower).'){\\makebox('.
            $this->number($w).'mm,'.$this->number($h).'mm)[c]{\\includegraphics[width='.
            $this->number($w).'mm,height='.$this->number($h).'mm,keepaspectratio]{'.
            $filename.'}}}';
    }

    private function rectangle(array $element, float $x, float $lower, float $w, float $h): string
    {
        $id = (string) ($element['id'] ?? '(unknown)');
        $strokeWidth = (float) ($element['strokeWidth'] ?? 0);
        if ($strokeWidth < 0 || $strokeWidth > 5) {
            throw new InvalidArgumentException("Canvas rectangle element {$id} has an invalid stroke width.");
        }
        $stroke = $this->color($element['strokeColor'] ?? null, $id);
        $output = '';
        if (($element['fill'] ?? null) !== null) {
            $fill = $this->color($element['fill'], $id);
            $output .= '\\put('.$this->number($x).','.$this->number($lower).'){\\color[HTML]{'.$fill.
                '}\\rule{'.$this->number($w).'mm}{'.$this->number($h).'mm}}';
        }
        if ($strokeWidth > 0) {
            $width = $this->number($strokeWidth).'pt';
            $output .= '\\linethickness{'.$width.'}\\color[HTML]{'.$stroke.'}';
            $output .= '\\put('.$this->number($x).','.$this->number($lower).'){\\line(1,0){'.$this->number($w).'}}';
            $output .= '\\put('.$this->number($x).','.$this->number($lower + $h).'){\\line(1,0){'.$this->number($w).'}}';
            $output .= '\\put('.$this->number($x).','.$this->number($lower).'){\\line(0,1){'.$this->number($h).'}}';
            $output .= '\\put('.$this->number($x + $w).','.$this->number($lower).'){\\line(0,1){'.$this->number($h).'}}';
        }

        return $output;
    }

    private function line(array $element, float $x, float $y, float $w, float $h): string
    {
        $id = (string) ($element['id'] ?? '(unknown)');
        $width = (float) ($element['strokeWidth'] ?? 0);
        if ($width < 0 || $width > 5) {
            throw new InvalidArgumentException("Canvas line element {$id} has an invalid stroke width.");
        }
        $color = $this->color($element['strokeColor'] ?? null, $id);
        $orientation = $element['orientation'] ?? null;
        $startY = $orientation === 'horizontal' ? 297 - $y : 297 - $y - $h;
        $length = $orientation === 'horizontal' ? $w : ($orientation === 'vertical' ? $h : null);
        if ($length === null) {
            throw new InvalidArgumentException("Canvas line element {$id} has an invalid orientation.");
        }
        $slope = $orientation === 'horizontal' ? '(1,0)' : '(0,1)';

        return '\\linethickness{'.$this->number($width).'pt}\\color[HTML]{'.$color.'}\\put('.
            $this->number($x).','.$this->number($startY).'){\\line'.$slope.'{'.$this->number($length).'}}';
    }

    private function boxes(array $element, float $x, float $lower, float $height, string $id): string
    {
        $count = filter_var($element['count'] ?? null, FILTER_VALIDATE_INT);
        $cellW = (float) ($element['cellW'] ?? 0);
        $gap = (float) ($element['gap'] ?? 0);
        $strokeWidth = (float) ($element['strokeWidth'] ?? 0);
        if ($count === false || $count < 1 || $count > 20 || $cellW < 1 || $height < 1 || $gap < 0 || $strokeWidth < 0 || $strokeWidth > 5) {
            throw new InvalidArgumentException("Canvas boxes element {$id} has invalid dimensions.");
        }
        $output = '\\setlength{\\fboxrule}{'.$this->number($strokeWidth).'pt}';
        if ($gap === 0.0) {
            $output .= '\\linethickness{'.$this->number($strokeWidth).'pt}';
            $output .= '\\put('.$this->number($x).','.$this->number($lower).'){\\framebox('.
                $this->number($count * $cellW).','.$this->number($height).'){}}';
            for ($index = 1; $index < $count; $index++) {
                $dividerX = $x + ($index * $cellW);
                $output .= '\\put('.$this->number($dividerX).','.$this->number($lower).'){\\line(0,1){'.
                    $this->number($height).'}}';
            }

            return $output;
        }
        for ($index = 0; $index < $count; $index++) {
            $left = $x + ($index * ($cellW + $gap));
            $output .= '\\put('.$this->number($left).','.$this->number($lower).'){\\framebox('.
                $this->number($cellW).','.$this->number($height).'){}}';
        }

        return $output;
    }

    private function textContent(string $text, array $values): string
    {
        $parts = preg_split('/(\{[^{}]+\})/', $text, -1, PREG_SPLIT_DELIM_CAPTURE);
        $escaped = '';
        foreach ($parts as $part) {
            if (preg_match('/\A\{([^{}]+)\}\z/', $part, $match)) {
                $placeholder = $match[1];
                if (! array_key_exists($placeholder, $values)) {
                    throw new InvalidArgumentException("Unknown canvas placeholder {{$placeholder}}.");
                }
                $value = $values[$placeholder];
                $escaped .= $placeholder === 'page' && $value === '\\thepage'
                    ? '\\thepage'
                    : $this->htmlToLatex->plain((string) $value);
            } else {
                $escaped .= $this->htmlToLatex->plain($part);
            }
        }
        $segments = preg_split('/(\*\*.*?\*\*)/s', $escaped, -1, PREG_SPLIT_DELIM_CAPTURE);
        $formatted = [];
        foreach ($segments as $segment) {
            $bold = str_starts_with($segment, '**') && str_ends_with($segment, '**');
            $content = $bold ? substr($segment, 2, -2) : $segment;
            $content = str_replace(["\r\n", "\r", "\n"], ['', '', '\\\\'], $content);
            $formatted[] = $bold ? '\\textbf{'.$content.'}' : $content;
        }

        return implode('', $formatted);
    }

    private function color(mixed $value, string $elementId): string
    {
        if (! is_string($value) || ! preg_match('/\A#?([0-9A-Fa-f]{6})\z/', $value, $match)) {
            throw new InvalidArgumentException("Canvas element {$elementId} has an invalid color.");
        }

        return strtoupper($match[1]);
    }

    private function number(float|int $value): string
    {
        return number_format((float) $value, 1, '.', '');
    }
}
