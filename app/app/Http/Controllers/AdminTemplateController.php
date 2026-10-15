<?php

namespace App\Http\Controllers;

use App\Models\TemplateDefinition;
use App\Services\LatexCompilerService;
use App\Services\TemplateLayoutSettings;
use App\Services\PaperTexBuilder;
use App\Services\TemplateService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Throwable;

class AdminTemplateController extends Controller
{
    public function index(TemplateService $templateService): Response
    {
        $templates = TemplateDefinition::query()
            ->with('versions')
            ->orderBy('name')
            ->get()
            ->map(fn (TemplateDefinition $template): array => [
                'id' => $template->id,
                'code' => $template->code,
                'name' => $template->name,
                'description' => $template->description,
                'versionCount' => $template->versions->count(),
                'activeVersion' => $templateService->getActiveVersion($template)?->version_number,
                'isDefault' => $template->code === 'UUM-EXAM',
            ]);

        return Inertia::render('Admin/Templates/Index', ['templates' => $templates]);
    }

    public function create(): Response
    {
        return Inertia::render('Admin/Templates/Edit', [
            'template' => null,
            'defaultSettings' => app(TemplateLayoutSettings::class)->defaults(),
            'flash' => ['success' => session('success')],
        ]);
    }

    public function store(Request $request, TemplateService $templateService): RedirectResponse
    {
        $validated = $request->validate($this->formRules(true));
        $layoutSettings = app(TemplateLayoutSettings::class)->normalize($validated['layout_settings_json']);
        $logoPath = $request->hasFile('logo') ? $this->storeLogo($request) : null;
        if ($logoPath !== null) {
            $layoutSettings['logo_path'] = $logoPath;
        }

        try {
            $template = $templateService->createTemplateDefinition(
                [
                    'code' => $validated['code'],
                    'name' => $validated['name'],
                    'description' => $validated['description'] ?? null,
                    'created_by' => $request->user()->id,
                ],
                [
                    'layout_settings_json' => $layoutSettings,
                    'created_by' => $request->user()->id,
                    'is_approved' => (bool) ($validated['is_approved'] ?? false),
                ],
            );
        } catch (Throwable $exception) {
            if ($logoPath !== null) {
                Storage::disk('local')->delete($logoPath);
            }

            throw $exception;
        }

        return redirect()->route('admin.templates.edit', $template)->with('success', 'Template created.');
    }

    public function edit(TemplateDefinition $template, TemplateLayoutSettings $layoutSettings): Response
    {
        $template->load(['versions.creator']);
        $latestVersion = $template->versions->sortByDesc('version_number')->first();
        $latestSettings = $latestVersion?->layout_settings_json ?? [];

        return Inertia::render('Admin/Templates/Edit', [
            'template' => [
                'id' => $template->id,
                'code' => $template->code,
                'name' => $template->name,
                'description' => $template->description,
                'version' => $latestVersion?->version_number,
                'isApproved' => $latestVersion?->is_approved ?? false,
                'isDefault' => $template->code === 'UUM-EXAM',
                'hasLogo' => $this->resolveLogoPath($latestSettings) !== null,
                'layoutSettings' => $layoutSettings->normalize($latestSettings),
                'versions' => $template->versions
                    ->sortByDesc('version_number')
                    ->values()
                    ->map(fn ($version): array => [
                        'number' => $version->version_number,
                        'isApproved' => $version->is_approved,
                        'createdAt' => $version->created_at?->toDateString(),
                        'creator' => $version->creator?->name,
                    ]),
            ],
            'defaultSettings' => $layoutSettings->defaults(),
            'flash' => ['success' => session('success')],
        ]);
    }

    public function update(
        Request $request,
        TemplateDefinition $template,
        TemplateService $templateService,
        TemplateLayoutSettings $layoutSettings,
    ): RedirectResponse {
        $validated = $request->validate($this->formRules(false));
        $latestSettings = $template->versions()->orderByDesc('version_number')->first()?->layout_settings_json ?? [];
        $newLogoPath = $request->hasFile('logo') ? $this->storeLogo($request) : null;
        $settings = $layoutSettings->normalize($validated['layout_settings_json']);
        $logoPath = $newLogoPath ?? $this->resolveLogoPath($latestSettings);
        if ($logoPath !== null) {
            $settings['logo_path'] = $logoPath;
        }

        try {
            DB::transaction(function () use ($template, $validated, $request, $templateService, $settings): void {
                $template->update([
                    'name' => $validated['name'],
                    'description' => $validated['description'] ?? null,
                ]);
                $templateService->createTemplateVersion(
                    $template,
                    $settings,
                    $request->user()->id,
                    (bool) ($validated['is_approved'] ?? false),
                );
            });
        } catch (Throwable $exception) {
            if ($newLogoPath !== null) {
                Storage::disk('local')->delete($newLogoPath);
            }

            throw $exception;
        }

        return redirect()->route('admin.templates.edit', $template)->with('success', 'A new template version was saved.');
    }

    public function preview(
        Request $request,
        LatexCompilerService $compiler,
        PaperTexBuilder $texBuilder,
        TemplateService $templateService,
        TemplateLayoutSettings $layoutSettings,
    )
    {
        $validated = $request->validate([
            'template_id' => ['required', 'integer', 'exists:template_definitions,id'],
        ]);
        $rawSettings = $request->input('layout_settings_json');
        if (is_string($rawSettings)) {
            try {
                $rawSettings = json_decode($rawSettings, true, 512, JSON_THROW_ON_ERROR);
            } catch (\JsonException $exception) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'layout_settings_json' => ['The preview settings must be valid JSON.'],
                ]);
            }
        }
        if (! is_array($rawSettings)) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'layout_settings_json' => ['Preview settings are required.'],
            ]);
        }
        $settings = $layoutSettings->normalize($rawSettings);

        $template = TemplateDefinition::with('versions')->findOrFail($validated['template_id']);
        $version = $template->versions->sortByDesc('version_number')->first();
        abort_unless($version, 422, 'Save a template version before generating its PDF preview.');

        $savedSettings = is_array($version->layout_settings_json) ? $version->layout_settings_json : [];
        $logoPath = $this->resolveLogoPath($savedSettings);
        if ($logoPath === null) {
            $fallbackLogo = storage_path('app/templates/uum_logo.png');
            $logoPath = File::isFile($fallbackLogo) ? $fallbackLogo : null;
        }
        $logoFilename = null;
        $assets = ['components.tex' => resource_path('latex/components.tex')];
        if ($logoPath !== null) {
            $logoFilename = 'template-logo.'.strtolower(pathinfo($logoPath, PATHINFO_EXTENSION));
            $assets[$logoFilename] = $logoPath;
        }

        $questions = [
            [
                'number' => 1,
                'stem' => 'A program stores a temperature reading before displaying a message.',
                'marks' => 5,
                'parts' => [
                    ['label' => 'a', 'stem' => 'Name a suitable numeric data type for the reading.', 'marks' => 1],
                    ['label' => 'b', 'stem' => 'Explain why a variable is useful in this program.', 'marks' => 2],
                    ['label' => 'c', 'stem' => 'Give one valid variable name and state its value.', 'marks' => 2],
                ],
            ],
            [
                'number' => 2,
                'stem' => 'Read the short code example and state the value printed at the end.',
                'codeBlock' => "\$total = 0;\nfor (\$item = 1; \$item <= 4; \$item++) {\n    \$total += \$item;\n}\necho \$total;",
                'marks' => 4,
                'parts' => [],
            ],
            [
                'number' => 3,
                'stem' => 'In the expression',
                'inlineCode' => 'total += price',
                'marks' => 3,
                'parts' => [],
            ],
            [
                'number' => 4,
                'stem' => 'A community library is planning a small lending application. Describe how the application could record a book loan, identify the borrower, and later determine whether the book is overdue. Explain the role of each item of information and how the system could respond when a due date has passed.',
                'marks' => 8,
                'parts' => [],
            ],
            [
                'number' => 5,
                'stem' => 'A collection contains the names of five items. Describe one operation that would add another name and one operation that would locate a given name.',
                'marks' => 4,
                'parts' => [],
            ],
            [
                'number' => 6,
                'stem' => 'Explain one benefit of separating data storage from the user interface in a small application.',
                'marks' => 3,
                'parts' => [],
            ],
        ];
        $input = $templateService->mapToPaperTexInput(
            $settings,
            ['code' => 'CSCI 204', 'name' => 'Programming Foundations'],
            [
                'title' => 'Programming Foundations: Practice Assessment',
                'examType' => 'PRACTICE ASSESSMENT',
                'semesterName' => 'AUTUMN TERM',
                'session' => '2026/2027',
                'examDate' => '14 OCTOBER 2026',
                'examTime' => '9.00 A.M. - 11.00 A.M. (2 HOURS)',
                'venue' => 'ROOM 101',
                'questionCount' => 6,
            ],
            [[
                'title' => 'Programming Concepts',
                'instructions' => 'Answer all questions.',
                'questions' => $questions,
            ]],
            $logoFilename,
        );

        try {
            $pdf = $compiler->compile(
                fn (?int $bodyPages): string => $texBuilder->build($input, $bodyPages),
                $assets,
            );
        } catch (RuntimeException $exception) {
            return response($exception->getMessage(), 422, [
                'Content-Type' => 'text/plain; charset=UTF-8',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        }

        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="template-preview.pdf"',
            'Cache-Control' => 'no-store',
        ]);
    }

    public function logo(TemplateDefinition $template)
    {
        $settings = $template->versions()->orderByDesc('version_number')->first()?->layout_settings_json ?? [];
        $path = $this->resolveLogoPath($settings) ?? storage_path('app/templates/uum_logo.png');
        abort_unless(File::isFile($path), 404, 'The UUM template logo is unavailable.');

        return response()->file($path, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function formRules(bool $creating): array
    {
        $codeRules = ['required', 'string', 'max:50', 'alpha_dash'];
        $codeRules[] = $creating
            ? 'unique:template_definitions,code'
            : Rule::unique('template_definitions', 'code')->ignore(request()->route('template'));

        return [
            'code' => $codeRules,
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:10000'],
            'layout_settings_json' => ['required', 'array'],
            'logo' => ['sometimes', 'file', 'mimes:png,jpg,jpeg', 'max:2048'],
            'is_approved' => ['sometimes', 'boolean'],
        ];
    }

    private function storeLogo(Request $request): string
    {
        $file = $request->file('logo');
        $extension = $file->extension();
        $path = Storage::disk('local')->putFileAs(
            'template-logos',
            $file,
            Str::uuid().'.'.$extension,
        );
        if (! is_string($path)) {
            throw new RuntimeException('The uploaded template logo could not be saved.');
        }

        return $path;
    }

    private function resolveLogoPath(mixed $settings): ?string
    {
        $path = is_array($settings) ? ($settings['logo_path'] ?? null) : null;
        if (! is_string($path) || ! preg_match('/\Atemplate-logos\/[a-f0-9-]{36}\.(png|jpg|jpeg)\z/i', $path)) {
            return null;
        }

        return Storage::disk('local')->exists($path) ? $path : null;
    }
}
