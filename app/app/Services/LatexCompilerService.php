<?php

namespace App\Services;

use Closure;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\Process\Exception\ProcessTimedOutException;
use Symfony\Component\Process\Process;

/**
 * Runs pdflatex. It does NOT build .tex content and does NOT store PDFs.
 * The caller builds the .tex (PaperTexBuilder) and stores the returned bytes.
 */
class LatexCompilerService
{
    /**
     * @param  string|Closure  $tex     Full .tex source, or fn(?int $bodyPages): string.
     *                                  The closure runs once per pass: null on pass 1,
     *                                  the body page count (cover excluded) on pass 2.
     * @param  array<string,string>  $assets  file name inside the work dir => absolute source path
     * @return string  PDF bytes
     */
    public function compile(string|Closure $tex, array $assets = []): string
    {
        $binary = (string) config('eqms.pdflatex_bin');
        if ($binary === '' || !is_file($binary)) {
            throw new RuntimeException('pdflatex not found. Set PDFLATEX_BIN in .env (full path, forward slashes) and restart Apache.');
        }

        $dir = storage_path('app/latex/' . Str::uuid());
        File::ensureDirectoryExists($dir);

        try {
            foreach ($assets as $name => $source) {
                if (File::isFile($source)) {
                    File::copy($source, $dir . '/' . basename($name));
                }
            }

            // Pass 1: writes exam.aux, which holds the LastPage label.
            $this->runPass($binary, $dir, $this->resolve($tex, null));

            // Pass 2: page references settle; the closure may now print the real page count.
            $pages = $this->bodyPages($dir . '/exam.aux');
            $this->runPass($binary, $dir, $this->resolve($tex, $pages));

            $pdf = $dir . '/exam.pdf';
            if (!is_file($pdf)) {
                throw new RuntimeException('pdflatex finished but no PDF was produced.');
            }

            return File::get($pdf);
        } finally {
            File::deleteDirectory($dir);
        }
    }

    private function resolve(string|Closure $tex, ?int $pages): string
    {
        return $tex instanceof Closure ? (string) $tex($pages) : $tex;
    }

    private function runPass(string $binary, string $dir, string $source): void
    {
        File::put($dir . '/exam.tex', $source);

        $process = new Process(
            [$binary, '-no-shell-escape', '-interaction=nonstopmode', '-halt-on-error', 'exam.tex'],
            $dir,
            ['openin_any' => 'p', 'openout_any' => 'p'] // added to the inherited environment
        );
        $process->setTimeout((int) config('eqms.pdf_timeout', 60));

        try {
            $process->run();
        } catch (ProcessTimedOutException $e) {
            throw new RuntimeException('PDF generation timed out. If this is the first run after installing MiKTeX, packages may still be downloading; compile once from a terminal first.');
        }

        if (! $process->isSuccessful()) {
            $log = $dir . '/exam.log';
            $logContents = is_file($log) ? (string) File::get($log) : '';

            // MiKTeX can return a non-zero status after producing a valid PDF when
            // it installs a package or requests a references rerun. Only reject
            // the pass when the transcript contains an actual LaTeX error.
            if (is_file($dir . '/exam.pdf') && ! preg_match('/^!\s/m', $logContents)) {
                return;
            }

            if (is_file($log)) {
                File::copy($log, storage_path('logs/latex-last-error.log')); // for debugging only
            }
            File::copy($dir . '/exam.tex', storage_path('logs/latex-last-error.tex'));
            throw new RuntimeException($this->friendlyError($process->getOutput() . $process->getErrorOutput(), $source));
        }
    }

    /** Reads N from \newlabel{LastPage}{{}{N}...} (number of the last numbered body page). */
    private function bodyPages(string $auxPath): ?int
    {
        if (!is_file($auxPath)) {
            return null;
        }
        if (preg_match('/\\\\newlabel\{LastPage\}\{\{[^}]*\}\{(\d+)\}/', (string) file_get_contents($auxPath), $m)) {
            return (int) $m[1];
        }
        return null;
    }

    /** First "!" error only, mapped back to a question through the "% Q<n>" marker comments. */
    private function friendlyError(string $output, string $source): string
    {
        $lines = preg_split('/\R/', $output);

        foreach ($lines as $i => $line) {
            if (!str_starts_with($line, '!')) {
                continue;
            }

            $message = trim($line);
            $texLine = null;
            $context = '';
            $limit = min($i + 8, count($lines));
            for ($j = $i + 1; $j < $limit; $j++) {
                if (preg_match('/^l\.(\d+)\s?(.*)$/', $lines[$j], $m)) {
                    $texLine = (int) $m[1];
                    $context = trim($m[2]);
                    break;
                }
            }

            $where = '';
            if ($texLine !== null) {
                $src = preg_split('/\R/', $source);
                for ($k = min($texLine, count($src)) - 1; $k >= 0; $k--) {
                    if (preg_match('/^% Q(\d+)\b/', $src[$k], $m)) {
                        $where = ' (near Question ' . $m[1] . ')';
                        break;
                    }
                }
            }

            return $message . $where . ($context !== '' ? ' | ' . $context : '');
        }

        $details = trim($output);

        return 'LaTeX failed without a readable error.'
            .($details !== '' ? ' Compiler output: '.substr($details, -1000) : '')
            .' See storage/logs/latex-last-error.log.';
    }
}