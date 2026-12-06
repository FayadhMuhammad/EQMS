<?php

namespace App\Services;

use DOMDocument;
use DOMNode;
use DOMText;
use Throwable;

class HtmlToLatexService
{
    private const MAX_LIST_DEPTH = 3;

    private const ALLOWED_MATH_COMMANDS = [
        'frac', 'dfrac', 'sqrt', 'sum', 'prod', 'int', 'lim', 'infty', 'cdot', 'times', 'div', 'pm',
        'leq', 'geq', 'neq', 'approx', 'equiv', 'to', 'rightarrow', 'Rightarrow', 'Leftrightarrow',
        'alpha', 'beta', 'gamma', 'delta', 'theta', 'lambda', 'mu', 'pi', 'sigma', 'omega', 'Delta',
        'Sigma', 'Omega', 'log', 'ln', 'sin', 'cos', 'tan', 'min', 'max', 'bmod', 'pmod', 'mathrm',
        'mathbf', 'text', 'left', 'right', 'ldots', 'cdots', 'in', 'notin', 'subset', 'subseteq',
        'cup', 'cap', 'emptyset', 'forall', 'exists', 'neg', 'land', 'lor', 'oplus', 'lfloor',
        'rfloor', 'lceil', 'rceil',
    ];

    public function convert(?string $html): string
    {
        if ($html === null || trim($html) === '') {
            return '';
        }

        $previousErrorMode = libxml_use_internal_errors(true);
        $document = new DOMDocument('1.0', 'UTF-8');

        try {
            $document->loadHTML(
                '<?xml encoding="UTF-8"><div id="html-to-latex-root">'.$html.'</div>',
                LIBXML_NONET | LIBXML_HTML_NODEFDTD,
            );

            $root = $document->getElementsByTagName('div')->item(0);

            $rendered = $root === null ? $this->fallbackPlainText($html) : trim($this->renderFlow($root));

            return $this->separateFormattingBoundaries($rendered);
        } catch (Throwable) {
            return $this->fallbackPlainText($html);
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previousErrorMode);
        }
    }

    public function plain(string $text): string
    {
        $output = '';
        foreach (preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $character) {
            $output .= match ($character) {
                '‘' => '`',
                '’' => "'",
                '“' => '``',
                '”' => "''",
                '–' => '--',
                '—' => '---',
                '…' => '\\ldots{}',
                "\u{00A0}" => '~',
                '½' => '\\textonehalf{}',
                '¼' => '\\textonequarter{}',
                '¾' => '\\textthreequarters{}',
                '°' => '\\textdegree{}',
                '×' => '\\texttimes{}',
                '÷' => '\\textdiv{}',
                '±' => '\\textpm{}',
                default => $this->escapeCharacter($character),
            };
        }

        return $output;
    }

    private function renderFlow(DOMNode $parent, int $listDepth = 0): string
    {
        $blocks = [];
        $inline = '';

        foreach ($parent->childNodes as $node) {
            if ($node instanceof DOMText) {
                $inline .= $this->renderText($node->nodeValue ?? '');

                continue;
            }

            if ($node->nodeType !== XML_ELEMENT_NODE) {
                continue;
            }

            $tag = strtolower($node->nodeName);
            if ($tag === 'script' || $tag === 'style') {
                continue;
            }

            if ($tag === 'p' || $tag === 'pre' || $tag === 'ul' || $tag === 'ol') {
                $this->appendBlock($blocks, $inline);
                $inline = '';

                if ($tag === 'p') {
                    $paragraph = trim($this->renderFlow($node, $listDepth));
                    $this->appendBlock($blocks, $paragraph);
                } elseif ($tag === 'pre') {
                    $listing = $this->renderPre($node->textContent);
                    $this->appendBlock($blocks, $listing);
                } else {
                    $list = $this->renderList($node, $listDepth);
                    $this->appendBlock($blocks, $list);
                }

                continue;
            }

            if (in_array($tag, ['span', 'div', 'a'], true)) {
                $content = $this->renderFlow($node, $listDepth);
                $inline .= $tag === 'span'
                    ? $this->wrapFontFamily($node, $content)
                    : $content;

                continue;
            }

            if ($tag === 'br') {
                $inline .= '\\newline';

                continue;
            }

            if ($tag === 'code') {
                $codeText = strtr($node->textContent, [
                    '‘' => "'",
                    '’' => "'",
                    '“' => '"',
                    '”' => '"',
                    '–' => '-',
                    '—' => '-',
                ]);
                $code = $this->escapeText($this->replaceUnsupportedUnicode($codeText, false));
                $code = str_replace(
                    ["'", '`'],
                    ['\\textquotesingle{}', '\\textasciigrave{}'],
                    $code,
                );
                if ($code !== '') {
                    $inline .= '\\texttt{'.$code.'}';
                }

                continue;
            }

            if (in_array($tag, ['ul', 'ol'], true)) {
                $inline .= $this->renderList($node, $listDepth);

                continue;
            }

            if ($this->isFormattingTag($tag)) {
                $content = $this->renderFlow($node, $listDepth);
                if ($this->containsBlockElement($node)) {
                    $inline .= $content;
                } else {
                    $inline .= $this->wrapFormatting($tag, $content);
                }

                continue;
            }

            $inline .= $this->renderPlainNodeText($node);
        }

        $this->appendBlock($blocks, $inline);

        return implode("\n\n", $blocks);
    }

    private function renderList(DOMNode $list, int $depth): string
    {
        $items = [];
        foreach ($list->childNodes as $child) {
            if ($child->nodeType === XML_ELEMENT_NODE && strtolower($child->nodeName) === 'li') {
                $content = trim($this->renderFlow($child, $depth + 1));
                if ($content !== '') {
                    $items[] = $content;
                }
            }
        }

        if ($items === []) {
            return '';
        }

        if ($depth >= self::MAX_LIST_DEPTH) {
            return implode("\n", array_map(
                static fn (string $item): string => '\\textbullet{} '.$item.'\\newline',
                $items,
            ));
        }

        $environment = strtolower($list->nodeName) === 'ol' ? 'enumerate' : 'itemize';
        $renderedItems = implode("\n", array_map(
            static fn (string $item): string => '\\item '.$item,
            $items,
        ));

        return "\\begin{{$environment}}[leftmargin=*,itemsep=0.3ex,topsep=0.5ex]\n"
            .$renderedItems
            ."\n\\end{{$environment}}";
    }

    private function renderPre(string $text): string
    {
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        $lines = explode("\n", str_replace("\t", '  ', $text));
        $lines = array_map(static fn (string $line): string => rtrim($line), $lines);

        while ($lines !== [] && trim($lines[0]) === '') {
            array_shift($lines);
        }
        while ($lines !== [] && trim($lines[array_key_last($lines)]) === '') {
            array_pop($lines);
        }

        if ($lines === []) {
            return '';
        }

        $text = implode("\n", $lines);
        $text = strtr($text, [
            '├' => '|',
            '└' => '`',
            '│' => '|',
            '─' => '-',
            '‘' => "'",
            '’' => "'",
            '“' => '"',
            '”' => '"',
            '–' => '-',
            '—' => '-',
        ]);
        $text = preg_replace('/\\\\end\{lstlisting\}/i', '\\\\end{ lstlisting}', $text) ?? $text;
        $text = $this->replaceUnsupportedUnicode($text, true);

        return "\\begin{lstlisting}\n".$text."\n\\end{lstlisting}";
    }

    private function renderText(string $text): string
    {
        $dollars = $this->unescapedDollarOffsets($text);
        if (count($dollars) % 2 !== 0) {
            return $this->plain($text);
        }
        if ($dollars === []) {
            return $this->plain($text);
        }

        $output = '';
        $offset = 0;

        for ($index = 0; $index < count($dollars); $index += 2) {
            $open = $dollars[$index];
            $close = $dollars[$index + 1];
            $output .= $this->plain(substr($text, $offset, $open - $offset));

            $expression = substr($text, $open + 1, $close - $open - 1);
            if ($this->isAllowedMath($expression)) {
                $output .= '$'.$expression.'$';
            } else {
                $output .= '\\$'.$this->plain($expression).'\\$';
            }

            $offset = $close + 1;
        }

        return $output.$this->plain(substr($text, $offset));
    }

    private function unescapedDollarOffsets(string $text): array
    {
        $offsets = [];
        $length = strlen($text);

        for ($index = 0; $index < $length; $index++) {
            if ($text[$index] !== '$') {
                continue;
            }

            $slashes = 0;
            for ($previous = $index - 1; $previous >= 0 && $text[$previous] === '\\'; $previous--) {
                $slashes++;
            }

            if ($slashes % 2 === 0) {
                $offsets[] = $index;
            }
        }

        return $offsets;
    }

    private function isAllowedMath(string $expression): bool
    {
        preg_match_all('/./us', $expression, $characters);
        if (count($characters[0]) > 200) {
            return false;
        }

        $braceDepth = 0;
        $length = strlen($expression);

        for ($index = 0; $index < $length; $index++) {
            $character = $expression[$index];

            if ($character === '\\') {
                if ($index + 1 >= $length) {
                    return false;
                }

                $next = $expression[$index + 1];
                if (str_contains('{},.', $next)) {
                    $index++;

                    continue;
                }

                if (! preg_match('/[A-Za-z]/', $next)) {
                    return false;
                }

                preg_match('/^[A-Za-z]+/', substr($expression, $index + 1), $commandMatch);
                $command = $commandMatch[0] ?? '';
                if (! in_array($command, self::ALLOWED_MATH_COMMANDS, true)) {
                    return false;
                }

                $index += strlen($command);
                if ($command === 'text') {
                    if (($expression[$index + 1] ?? '') !== '{') {
                        return false;
                    }

                    $textStart = $index + 2;
                    $textEnd = strpos($expression, '}', $textStart);
                    if ($textEnd === false) {
                        return false;
                    }

                    $textArgument = substr($expression, $textStart, $textEnd - $textStart);
                    if (! preg_match('/^[A-Za-z0-9 ]*$/', $textArgument)) {
                        return false;
                    }

                    $index = $textEnd;

                    continue;
                }

                if ($command === 'left' || $command === 'right') {
                    if (! str_contains('()[]|.', $expression[$index + 1] ?? '')) {
                        return false;
                    }

                    $index++;
                }

                continue;
            }

            if ($character === '{') {
                $braceDepth++;

                continue;
            }
            if ($character === '}') {
                if (--$braceDepth < 0) {
                    return false;
                }

                continue;
            }

            if (! preg_match('/^[A-Za-z0-9\s^_()\[\]|+\-=<>\/!,.:\';]$/', $character)) {
                return false;
            }
        }

        return $braceDepth === 0;
    }

    private function renderPlainNodeText(DOMNode $node): string
    {
        $output = '';
        foreach ($node->childNodes as $child) {
            if ($child instanceof DOMText) {
                $output .= $this->renderText($child->nodeValue ?? '');
            } elseif ($child->nodeType === XML_ELEMENT_NODE
                && ! in_array(strtolower($child->nodeName), ['script', 'style'], true)) {
                $output .= $this->renderPlainNodeText($child);
            }
        }

        return $output;
    }

    private function containsBlockElement(DOMNode $node): bool
    {
        foreach ($node->childNodes as $child) {
            if ($child->nodeType !== XML_ELEMENT_NODE) {
                continue;
            }

            if (in_array(strtolower($child->nodeName), ['p', 'pre', 'ul', 'ol'], true)
                || $this->containsBlockElement($child)) {
                return true;
            }
        }

        return false;
    }

    private function isFormattingTag(string $tag): bool
    {
        return in_array($tag, ['strong', 'b', 'em', 'i', 'u', 'sub', 'sup', 'code'], true);
    }

    private function wrapFormatting(string $tag, string $content): string
    {
        if ($content === '') {
            return '';
        }

        $command = match ($tag) {
            'strong', 'b' => 'textbf',
            'em', 'i' => 'textit',
            'u' => 'underline',
            'sub' => 'textsubscript',
            'sup' => 'textsuperscript',
            default => '',
        };

        return $command === '' ? $content : '\\'.$command.'{'.$content.'}';
    }

    private function wrapFontFamily(DOMNode $node, string $content): string
    {
        if ($content === '' || ! $node instanceof \DOMElement) {
            return $content;
        }

        $style = $node->getAttribute('style');
        if (! preg_match('/(?:^|;)\s*font-family\s*:\s*([^;]+)/i', $style, $matches)) {
            return $content;
        }

        $command = match (strtolower(trim($matches[1], " \t\n\r\0\x0B\"'"))) {
            'serif' => 'textrm',
            'sans-serif' => 'textsf',
            'monospace' => 'texttt',
            default => '',
        };

        return $command === '' ? $content : '\\'.$command.'{'.$content.'}';
    }

    private function appendBlock(array &$blocks, string $block): void
    {
        $block = trim($block);
        if ($block !== '') {
            $blocks[] = $block;
        }
    }

    private function escapeText(string $text): string
    {
        $output = '';
        foreach (preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $character) {
            $output .= $this->escapeCharacter($character);
        }

        return $output;
    }

    private function escapeCharacter(string $character): string
    {
        return match ($character) {
            '&' => '\\&',
            '%' => '\\%',
            '$' => '\\$',
            '#' => '\\#',
            '_' => '\\_',
            '{' => '\\{',
            '}' => '\\}',
            '\\' => '\\textbackslash{}',
            '~' => '\\textasciitilde{}',
            '^' => '\\textasciicircum{}',
            default => $this->isSupportedUnicode($character) ? $character : '?',
        };
    }

    private function isSupportedUnicode(string $character): bool
    {
        return ord($character[0]) < 0x80
            || preg_match('/^[\p{Latin}\p{M}]$/u', $character) === 1;
    }

    private function replaceUnsupportedUnicode(string $text, bool $code): string
    {
        $output = '';
        foreach (preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $character) {
            if (ord($character[0]) < 0x80 || (! $code && $this->isSupportedUnicode($character))) {
                $output .= $character;
            } else {
                $output .= '?';
            }
        }

        return $output;
    }

    private function fallbackPlainText(string $html): string
    {
        $withoutExecutableText = preg_replace(
            '~<(script|style)\b[^>]*>.*?</\1\s*>~is',
            ' ',
            $html,
        ) ?? '';
        $text = html_entity_decode(strip_tags($withoutExecutableText), ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return $this->plain($text);
    }

    private function separateFormattingBoundaries(string $latex): string
    {
        $latex = preg_replace_callback(
            '/([A-Za-z0-9])(\\\\(?:textbf|textit|underline|textsubscript|textsuperscript)\{([^{}]+)\})/',
            fn (array $matches): string => $this->needsFormattingBoundarySpace($matches[3])
                ? $matches[1].' '.$matches[2]
                : $matches[0],
            $latex,
        ) ?? $latex;

        return preg_replace_callback(
            '/(\\\\(?:textbf|textit|underline|textsubscript|textsuperscript)\{([^{}]+)\})([A-Za-z0-9])/',
            fn (array $matches): string => $this->needsFormattingBoundarySpace($matches[2])
                ? $matches[1].' '.$matches[3]
                : $matches[0],
            $latex,
        ) ?? $latex;
    }

    private function needsFormattingBoundarySpace(string $formattedContent): bool
    {
        $content = strip_tags($formattedContent);

        return strlen($content) > 1
            || preg_match('/^\d+$/', $content) === 1
            || preg_match('/^[A-Z]$/', $content) === 1;
    }
}
