<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Symfony\Component\Process\Exception\ProcessFailedException;
use Symfony\Component\Process\Process;

class VerifyLatexCompiler extends Command
{
    protected $signature = "latex:verify-compiler";
    protected $description = "Verify that the LaTeX compiler works and all required packages are available";

    public function handle(): int
    {
        $latexBinary = env('PDFLATEX_BIN', config('services.paper_pdf.latex_binary', 'pdflatex'));
        $workDirectory = storage_path('app/latex/' . Str::uuid());
        $logoPath = storage_path('app/templates/uum_logo.png');
        $hasLogo = File::isFile($logoPath);

        $this->info("Using LaTeX binary: {$latexBinary}");
        $this->info("Working directory: {$workDirectory}");
        $this->info("Logo available: " . ($hasLogo ? 'yes' : 'no'));

        File::ensureDirectoryExists($workDirectory);

        try {
            $texContent = $this->buildTestTexContent($hasLogo);
            $texPath = $workDirectory . '/test.tex';
            File::put($texPath, $texContent);

            if ($hasLogo) {
                File::copy($logoPath, $workDirectory . '/uum_logo.png');
            }

            $command = [
                $latexBinary,
                '-no-shell-escape',
                '-interaction=nonstopmode',
                '-halt-on-error',
                'test.tex',
            ];

            $allMissingPackages = [];
            $fullOutput = '';

            for ($pass = 1; $pass <= 2; $pass++) {
                $this->info("Running pass {$pass}/2...");

                $process = new Process(
                    $command,
                    $workDirectory,
                    [
                        'openin_any' => 'p',
                        'openout_any' => 'p',
                    ]
                );
                $process->setTimeout(120);

                try {
                    $process->mustRun();
                    $output = $process->getOutput();
                    $fullOutput .= $output;

                    $allMissingPackages = array_merge($allMissingPackages, $this->extractMissingPackages($output));
                } catch (ProcessFailedException $exception) {
                    $process = $exception->getProcess();
                    $stdout = $process->getOutput();
                    $stderr = $process->getErrorOutput();
                    $fullOutput .= $stdout . $stderr;

                    $allMissingPackages = array_merge($allMissingPackages, $this->extractMissingPackages($stdout));
                    $allMissingPackages = array_merge($allMissingPackages, $this->extractMissingPackages($stderr));

                    if (!empty($allMissingPackages)) {
                        $this->reportFailure($allMissingPackages, $fullOutput);
                        return self::FAILURE;
                    }

                    $this->error("LaTeX compilation failed (exit code: {$process->getExitCode()})");
                    $this->error($stdout ?: $stderr);
                    return self::FAILURE;
                }
            }

            if (!empty($allMissingPackages)) {
                $this->reportFailure($allMissingPackages, $fullOutput);
                return self::FAILURE;
            }

            $pdfPath = $workDirectory . '/test.pdf';
            if (!File::isFile($pdfPath)) {
                $this->error('PDF output file was not generated.');
                return self::FAILURE;
            }

            $this->info('LaTeX compiler verification passed.');
            $this->info("PDF generated: {$pdfPath}");
            $this->info('All required packages are available.');

            return self::SUCCESS;

        } finally {
            File::deleteDirectory($workDirectory);
            $this->info("Cleaned up temporary directory: {$workDirectory}");
        }
    }

    private function buildTestTexContent(bool $hasLogo): string
    {
        $packages = [
            'geometry',
            'fancyhdr',
            'lastpage',
            'graphicx',
            'enumitem',
            'listings',
        ];

        $logoCommand = $hasLogo
            ? '\includegraphics[width=2cm]{uum_logo.png}'
            : '\rule{2cm}{1cm}';

        $usepackageLines = implode("\n", array_map(
            fn (string $pkg) => '\usepackage{' . $pkg . '}',
            $packages
        ));

        return "\\documentclass[a4paper]{article}\n" .
            $usepackageLines . "\n" .
            "\\usepackage[utf8]{inputenc}\n" .
            "\\usepackage[T1]{fontenc}\n" .
            "\\begin{document}\n" .
            $logoCommand . "\n" .
            "\\section{Test Section}\n" .
            "\\begin{enumerate}[label=\\arabic*.]\n" .
            "\\item First item\n" .
            "\\item Second item\n" .
            "\\end{enumerate}\n" .
            "\\begin{lstlisting}[language=php]\n" .
            "echo 'Hello World';\n" .
            "\\end{lstlisting}\n" .
            "\\pagestyle{fancy}\n" .
            "\\fancyhf{}\n" .
            "\\fancyfoot[C]{Page \\thepage\\ of \\pageref{LastPage}}\n" .
            "Page \\thepage\\ of \\pageref{LastPage}\n" .
            "\\end{document}";
    }

    private function extractMissingPackages(string $output): array
    {
        $missing = [];
        $lines = explode("\n", $output);

        foreach ($lines as $line) {
            if (preg_match('/^! LaTeX Error: File ([^ ]+) not found/', $line, $matches)) {
                $missing[] = $matches[1];
            }
        }

        return $missing;
    }

    private function reportFailure(array $missingPackages, string $fullOutput): void
    {
        $this->error('LaTeX compiler verification passed.');
        $this->error('Missing packages: ' . implode(', ', array_unique($missingPackages)));
        $this->newLine();
        $this->error('Full output:');
        $this->line($fullOutput);
    }
}