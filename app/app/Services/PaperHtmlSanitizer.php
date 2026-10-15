<?php

namespace App\Services;

use DOMDocument;
use DOMElement;
use DOMNode;

class PaperHtmlSanitizer
{
    private const ALLOWED_TAGS = [
        'a', 'b', 'blockquote', 'br', 'caption', 'code', 'div', 'em', 'h2', 'h3', 'h4', 'hr', 'img',
        'i', 'li', 'math', 'mfrac', 'mfenced', 'mi', 'mn', 'mo', 'mover', 'mroot', 'mrow', 'ms',
        'mspace', 'msqrt', 'msub', 'msup', 'mtable', 'mtd', 'mtext', 'mtr', 'munder',
        'munderover', 'annotation-xml', 'ol', 'p', 'pre', 's', 'semantics', 'span', 'strong', 'sub',
        'sup', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'u', 'ul', 'annotation',
    ];

    private const DROP_TAGS = [
        'audio', 'button', 'embed', 'form', 'iframe', 'input', 'link', 'meta', 'object',
        'script', 'style', 'video',
    ];

    public function sanitize(string $html): string
    {
        $document = new DOMDocument('1.0', 'UTF-8');
        $previousErrorMode = libxml_use_internal_errors(true);

        try {
            $document->loadHTML(
                '<?xml encoding="UTF-8"><div id="paper-root">'.$html.'</div>',
                LIBXML_HTML_NODEFDTD | LIBXML_NONET,
            );
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previousErrorMode);
        }

        $root = $document->getElementById('paper-root');
        if (! $root) {
            throw new \RuntimeException('The examination paper content could not be parsed.');
        }

        $this->sanitizeChildren($root);
        $result = '';
        foreach ($root->childNodes as $child) {
            $result .= $document->saveHTML($child);
        }

        return $result;
    }

    private function sanitizeChildren(DOMNode $parent): void
    {
        foreach (iterator_to_array($parent->childNodes) as $child) {
            if (! $child instanceof DOMElement) {
                continue;
            }

            $tag = strtolower($child->tagName);
            if (in_array($tag, self::DROP_TAGS, true)) {
                $parent->removeChild($child);

                continue;
            }

            if (! in_array($tag, self::ALLOWED_TAGS, true)) {
                $this->sanitizeChildren($child);
                $this->unwrap($child);

                continue;
            }

            $allowedAttributes = ['alt', 'colspan', 'height', 'href', 'rowspan', 'scope', 'style', 'title', 'width'];
            if ($tag === 'img') {
                $allowedAttributes[] = 'src';
            }
            if (str_starts_with($tag, 'm')) {
                $allowedAttributes = [
                    ...$allowedAttributes,
                    'accent', 'accentunder', 'close', 'columnalign', 'columnspacing', 'display',
                    'fence', 'form', 'height', 'linethickness', 'lspace', 'mathvariant',
                    'maxsize', 'minsize', 'movablelimits', 'open', 'rowalign', 'rowspacing',
                    'rspace', 'separators', 'stretchy', 'symmetric', 'width', 'xmlns',
                ];
            }
            if (in_array($tag, ['annotation', 'annotation-xml'], true)) {
                $allowedAttributes[] = 'encoding';
            }

            foreach (iterator_to_array($child->attributes) as $attribute) {
                $name = strtolower($attribute->name);
                $value = trim($attribute->value);

                if (str_starts_with($name, 'on')) {
                    $child->removeAttributeNode($attribute);

                    continue;
                }

                if ($name === 'src' && !preg_match(
                    '#\A/lecturer/question-images/\d+/[a-f0-9]{32}\.(?:jpe?g|png|webp)\z#',
                    $value,
                )) {
                    $child->removeAttributeNode($attribute);

                    continue;
                }

                if ($name === 'href' && preg_match('/^(?:javascript|data|file):/i', $value)) {
                    $child->removeAttributeNode($attribute);

                    continue;
                }

                if (! in_array($name, $allowedAttributes, true)
                    || ($name === 'style' && preg_match('/url\s*\(|expression|@import|javascript|behavior\s*:/i', $value))) {
                    $child->removeAttributeNode($attribute);
                }
            }

            $this->sanitizeChildren($child);
        }
    }

    private function unwrap(DOMElement $element): void
    {
        $parent = $element->parentNode;
        if (! $parent) {
            return;
        }

        while ($element->firstChild) {
            $parent->insertBefore($element->firstChild, $element);
        }
        $parent->removeChild($element);
    }
}
