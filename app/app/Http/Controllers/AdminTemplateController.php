<?php

namespace App\Http\Controllers;

use App\Models\TemplateDefinition;
use App\Models\TemplateVersion;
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
        $definitions = TemplateDefinition::query()
            ->with('versions')
            ->orderBy('name')
            ->get();
        $activeVersionIds = $definitions
            ->map(fn (TemplateDefinition $template) => $templateService->getActiveVersion($template)?->getKey())
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->values();
        $versionQuery = TemplateVersion::query()
            ->with('templateDefinition')
            ->join('template_definitions', 'template_definitions.id', '=', 'template_versions.template_definition_id')
            ->select('template_versions.*');

        if ($activeVersionIds->isNotEmpty()) {
            $placeholders = implode(', ', array_fill(0, $activeVersionIds->count(), '?'));
            $versionQuery->orderByRaw(
                "CASE WHEN template_versions.id IN ({$placeholders}) THEN 0 ELSE 1 END",
                $activeVersionIds->all(),
            );
        }

        $versions = $versionQuery
            ->orderByDesc('template_versions.created_at')
            ->orderByDesc('template_versions.id')
            ->paginate(5)
            ->withQueryString();
        $versionItems = $versions->getCollection();
        $versionIds = collect($versionItems->modelKeys());
        $usedVersionIds = $this->usedTemplateVersionIds($versionIds);

        $templates = $versionItems
            ->groupBy('template_definition_id')
            ->map(function ($templateVersions) use ($activeVersionIds, $usedVersionIds): array {
                /** @var TemplateDefinition $template */
                $template = $templateVersions->first()->templateDefinition;

                return [
                    'id' => $template->id,
                    'code' => $template->code,
                    'name' => $template->name,
                    'description' => $template->description,
                    'versions' => $templateVersions
                        ->map(fn (TemplateVersion $version): array => [
                            'id' => $version->id,
                            'number' => $version->version_number,
                            'createdAt' => $version->created_at?->toDateString(),
                            'isCurrent' => $activeVersionIds->contains((int) $version->id),
                            'isDraft' => $version->is_draft,
                            'isDeletable' => ! $version->is_approved && ! in_array((int) $version->id, $usedVersionIds, true),
                        ]),
                ];
            })
            ->values();

        return Inertia::render('Admin/Templates/Index', [
            'templates' => $templates,
            'templatePagination' => [
                'currentPage' => $versions->currentPage(),
                'lastPage' => $versions->lastPage(),
                'from' => $versions->firstItem(),
                'to' => $versions->lastItem(),
                'total' => $versions->total(),
                'previousUrl' => $versions->previousPageUrl(),
                'nextUrl' => $versions->nextPageUrl(),
            ],
            'hasActiveDefault' => $templateService->getCurrentVersion() !== null,
            'flash' => ['success' => session('success'), 'error' => session('error')],
        ]);
    }

    public function create(Request $request): Response
    {
        $layoutSettings = app(TemplateLayoutSettings::class);
        $activeVersion = app(TemplateService::class)->getCurrentVersion();
        $initialName = $request->query('name', '');
        $initialStartFrom = $request->query('start_from', $activeVersion === null ? 'starter' : 'default');
        abort_unless(is_string($initialName) && mb_strlen($initialName) <= 255, 422, 'The template name is invalid.');
        abort_unless(in_array($initialStartFrom, ['blank', 'starter', 'default'], true), 422, 'The selected template starting point is invalid.');
        abort_unless($initialStartFrom !== 'default' || $activeVersion !== null, 422, 'There is no active default template to copy.');

        return Inertia::render('Admin/Templates/Create', [
            'template' => null,
            'defaultSettings' => app(\App\Services\TemplateStarter::class)->settings($layoutSettings),
            'starterSettings' => app(\App\Services\TemplateStarter::class)->settings($layoutSettings),
            'activeDefaultSettings' => $activeVersion === null
                ? null
                : $layoutSettings->normalize(
                    is_array($activeVersion->layout_settings_json) ? $activeVersion->layout_settings_json : [],
                ),
            'initialName' => $initialName,
            'initialCode' => $initialName === '' ? '' : $this->suggestTemplateCode($initialName),
            'initialStartFrom' => $initialStartFrom,
            'flash' => ['success' => session('success')],
        ]);
    }

    public function store(Request $request, TemplateService $templateService): RedirectResponse
    {
        $validated = $request->validate($this->formRules(true));
        $layoutService = app(TemplateLayoutSettings::class);
        if (isset($validated['start_from'])) {
            $layoutSettings = match ($validated['start_from']) {
                'starter' => app(\App\Services\TemplateStarter::class)->settings($layoutService),
                'blank' => $this->blankSettings($layoutService),
                'default' => $this->defaultSettings($templateService, $layoutService),
            };
        } else {
            $layoutSettings = $layoutService->normalize($validated['layout_settings_json']);
        }
        $logoPath = $request->hasFile('logo') ? $this->storeLogo($request) : null;
        if ($logoPath !== null) {
            $layoutSettings['logo_path'] = $logoPath;
            $this->setCoverLogoAsset($layoutSettings, $logoPath);
        }

        try {
            $this->assertCanvasAssetsExist($layoutSettings);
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
                    'is_approved' => false,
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

        return $this->renderEditor($template, $latestVersion, $layoutSettings);
    }

    public function editVersion(
        TemplateDefinition $template,
        TemplateVersion $version,
        TemplateLayoutSettings $layoutSettings,
    ): Response {
        abort_unless((int) $version->template_definition_id === (int) $template->id, 404);
        $template->load(['versions.creator']);

        return $this->renderEditor($template, $version, $layoutSettings);
    }

    public function update(
        Request $request,
        TemplateDefinition $template,
        TemplateService $templateService,
        TemplateLayoutSettings $layoutSettings,
    ): RedirectResponse {
        $sourceVersion = $template->versions()->orderByDesc('version_number')->firstOrFail();

        return $this->saveVersion($request, $template, $sourceVersion, $templateService, $layoutSettings, false);
    }

    public function updateVersion(
        Request $request,
        TemplateDefinition $template,
        TemplateVersion $version,
        TemplateService $templateService,
        TemplateLayoutSettings $layoutSettings,
    ): RedirectResponse {
        abort_unless((int) $version->template_definition_id === (int) $template->id, 404);

        return $this->saveVersion($request, $template, $version, $templateService, $layoutSettings, true);
    }

    private function saveVersion(
        Request $request,
        TemplateDefinition $template,
        TemplateVersion $sourceVersion,
        TemplateService $templateService,
        TemplateLayoutSettings $layoutSettings,
        bool $redirectToSavedVersion,
    ): RedirectResponse {
        $validated = $request->validate($this->formRules(false));
        $sourceSettings = is_array($sourceVersion->layout_settings_json) ? $sourceVersion->layout_settings_json : [];
        $newLogoPath = $request->hasFile('logo') ? $this->storeLogo($request) : null;
        $settings = $layoutSettings->normalize($validated['layout_settings_json']);
        $logoPath = $newLogoPath ?? $this->resolveLogoPath($sourceSettings);
        if ($logoPath !== null) {
            $settings['logo_path'] = $logoPath;
            if ($newLogoPath !== null || (int) ($validated['layout_settings_json']['schema'] ?? 0) !== 3) {
                $this->setCoverLogoAsset($settings, $logoPath);
            }
        }

        try {
            $this->assertCanvasAssetsExist($settings);
            $activate = (bool) ($validated['activate'] ?? false);
            $savedVersion = DB::transaction(function () use ($template, $sourceVersion, $validated, $request, $templateService, $settings, $activate): TemplateVersion {
                $template->update([
                    'name' => $validated['name'],
                    'description' => $validated['description'] ?? null,
                ]);
                return $templateService->saveDraftVersion(
                    $template,
                    $settings,
                    $request->user()->id,
                    $activate,
                    $sourceVersion->id,
                );
            });
        } catch (Throwable $exception) {
            if ($newLogoPath !== null) {
                Storage::disk('local')->delete($newLogoPath);
            }

            throw $exception;
        }

        $redirect = $redirectToSavedVersion
            ? redirect()->route('admin.templates.versions.edit', [$template, $savedVersion])
            : redirect()->route('admin.templates.edit', $template);

        return $redirect->with(
            'success',
            $activate ? 'The draft was saved and activated for new papers.' : 'The template draft was saved.',
        );
    }

    public function activateVersion(TemplateDefinition $template, TemplateVersion $version): RedirectResponse
    {
        abort_unless((int) $version->template_definition_id === (int) $template->id, 404);

        DB::transaction(function () use ($template, $version): void {
            TemplateDefinition::query()->orderBy('id')->lockForUpdate()->get();
            $lockedTemplate = TemplateDefinition::query()->whereKey($template->id)->firstOrFail();
            $lockedVersion = $lockedTemplate->versions()
                ->whereKey($version->id)
                ->lockForUpdate()
                ->firstOrFail();

            TemplateVersion::query()->update(['is_approved' => false]);
            $lockedVersion->update(['is_approved' => true, 'is_draft' => false]);
        });

        return redirect()->route('admin.templates.index')
            ->with('success', 'The selected version is now current for new lecturer papers.');
    }

    public function destroyVersion(TemplateDefinition $template, TemplateVersion $version): RedirectResponse
    {
        abort_unless((int) $version->template_definition_id === (int) $template->id, 404);

        $logoPath = $this->resolveLogoPath($version->layout_settings_json);
        $deleteResult = DB::transaction(function () use ($template, $version): string {
            TemplateDefinition::query()->whereKey($template->id)->lockForUpdate()->firstOrFail();
            $lockedVersion = TemplateVersion::query()
                ->where('template_definition_id', $template->id)
                ->whereKey($version->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedVersion->is_approved) {
                return 'current';
            }

            $isInUse = DB::table('examination_revisions')
                ->where('template_version_id', $lockedVersion->id)
                ->exists()
                || DB::table('render_requests')
                    ->where('template_version_id', $lockedVersion->id)
                    ->exists();

            if ($isInUse) {
                return 'in-use';
            }

            $lockedVersion->delete();

            return 'deleted';
        });

        if ($deleteResult === 'current') {
            return redirect()->route('admin.templates.index')
                ->with('error', 'The current template version cannot be deleted.');
        }

        if ($deleteResult === 'in-use') {
            return redirect()->route('admin.templates.index')
                ->with('error', 'This version cannot be deleted because it is used by existing papers or PDF records.');
        }

        if ($logoPath !== null && ! TemplateVersion::query()
            ->get()
            ->contains(fn (TemplateVersion $remainingVersion): bool => $this->resolveLogoPath($remainingVersion->layout_settings_json) === $logoPath)) {
            Storage::disk('local')->delete($logoPath);
        }

        return redirect()->route('admin.templates.index')->with('success', 'Template version deleted.');
    }

    public function destroy(TemplateDefinition $template): RedirectResponse
    {
        $logoPaths = $template->versions()
            ->get()
            ->map(fn (TemplateVersion $version): ?string => $this->resolveLogoPath($version->layout_settings_json))
            ->filter()
            ->unique()
            ->values();

        $deleteResult = DB::transaction(function () use ($template): string {
            TemplateDefinition::query()->orderBy('id')->lockForUpdate()->get();
            $lockedTemplate = TemplateDefinition::query()->whereKey($template->id)->firstOrFail();
            $versions = $lockedTemplate->versions()->lockForUpdate()->get();
            $versionIds = $versions->modelKeys();

            if ($versions->contains(fn (TemplateVersion $version): bool => $version->is_approved)) {
                return 'current';
            }

            $isInUse = DB::table('examination_revisions')
                ->whereIn('template_version_id', $versionIds)
                ->exists()
                || DB::table('render_requests')
                    ->whereIn('template_version_id', $versionIds)
                    ->exists();

            if ($isInUse) {
                return 'in-use';
            }

            $lockedTemplate->delete();

            return 'deleted';
        });

        if ($deleteResult === 'current') {
            return redirect()->route('admin.templates.index')
                ->with('error', 'Set another template as current before deleting this one.');
        }

        if ($deleteResult === 'in-use') {
            return redirect()->route('admin.templates.index')
                ->with('error', 'This template cannot be deleted because one or more of its versions are used by existing papers or PDF records.');
        }

        $remainingLogoPaths = TemplateVersion::query()
            ->get()
            ->map(fn (TemplateVersion $version): ?string => $this->resolveLogoPath($version->layout_settings_json))
            ->filter()
            ->all();
        foreach ($logoPaths as $logoPath) {
            if (! in_array($logoPath, $remainingLogoPaths, true)) {
                Storage::disk('local')->delete($logoPath);
            }
        }

        return redirect()->route('admin.templates.index')->with('success', 'Template deleted.');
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
            'template_id' => ['sometimes', 'nullable', 'integer', 'exists:template_definitions,id'],
            'logo' => ['sometimes', 'file', 'image', 'mimes:png,jpg,jpeg', 'max:2048'],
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
        $uploadedLogo = $request->file('logo');
        $images = [];
        if ($uploadedLogo !== null) {
            $assetId = (string) Str::uuid();
            $this->setPreviewLogoAsset($settings, $assetId);
            $images[$assetId] = [
                'path' => $uploadedLogo->getRealPath(),
                'ext' => strtolower($uploadedLogo->extension()),
            ];
        }
        $images = array_replace($this->canvasImages($settings), $images);
        $input = $templateService->mapCanvasPreviewInput($settings, $images);

        try {
            $pdf = $compiler->compile(
                fn (?int $bodyPages): string => $texBuilder->build($input, $bodyPages),
                $texBuilder->assets($input),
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

    public function previewVersion(
        TemplateDefinition $template,
        TemplateVersion $version,
        LatexCompilerService $compiler,
        PaperTexBuilder $texBuilder,
        TemplateService $templateService,
        TemplateLayoutSettings $layoutSettings,
    ) {
        abort_unless((int) $version->template_definition_id === (int) $template->id, 404);

        $savedSettings = is_array($version->layout_settings_json) ? $version->layout_settings_json : [];
        $settings = $layoutSettings->normalize($savedSettings);
        $this->assertCanvasAssetsExist($settings);
        $input = $templateService->mapCanvasPreviewInput($settings, $this->canvasImages($settings));

        try {
            $pdf = $compiler->compile(
                fn (?int $bodyPages): string => $texBuilder->build($input, $bodyPages),
                $texBuilder->assets($input),
            );
        } catch (RuntimeException $exception) {
            return response($exception->getMessage(), 422, [
                'Content-Type' => 'text/plain; charset=UTF-8',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        }

        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="template-'.$template->id.'-version-'.$version->version_number.'-preview.pdf"',
            'Cache-Control' => 'no-store',
        ]);
    }

    public function logo(TemplateDefinition $template)
    {
        $settings = $template->versions()->orderByDesc('version_number')->first()?->layout_settings_json ?? [];
        $storedLogoPath = $this->resolveLogoPath($settings);
        $path = $storedLogoPath === null
            ? storage_path('app/templates/uum_logo.png')
            : Storage::disk('local')->path($storedLogoPath);
        abort_unless(File::isFile($path), 404, 'The UUM template logo is unavailable.');

        return response()->file($path, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function uploadAsset(Request $request)
    {
        $request->validate([
            'image' => ['required', 'file', 'image', 'mimes:png,jpg,jpeg', 'max:2048'],
        ]);
        $path = $this->storeLogo($request, 'image');
        $assetId = pathinfo($path, PATHINFO_FILENAME);

        return response()->json([
            'assetId' => $assetId,
            'url' => route('admin.templates.assets.show', $assetId),
        ], 201);
    }

    public function asset(string $assetId)
    {
        if ($assetId === 'uum-logo') {
            $path = storage_path('app/templates/uum_logo.png');
        } elseif (preg_match('/\A[a-f0-9-]{36}\z/i', $assetId)) {
            $path = $this->findCanvasAssetPath($assetId);
        } else {
            abort(404);
        }
        abort_unless($path !== null && File::isFile($path), 404);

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
            'layout_settings_json' => [$creating ? 'required_without:start_from' : 'required', 'array'],
            'start_from' => ['sometimes', 'required', 'in:default,starter,blank'],
            'logo' => ['sometimes', 'file', 'image', 'mimes:png,jpg,jpeg', 'max:2048'],
            'activate' => ['sometimes', 'boolean'],
        ];
    }

    private function suggestTemplateCode(string $name): string
    {
        $base = Str::limit(Str::slug($name) ?: 'template', 50, '');
        $candidate = $base;
        $suffix = 2;
        while (TemplateDefinition::query()->where('code', $candidate)->exists()) {
            $ending = '-'.$suffix++;
            $candidate = substr($base, 0, 50 - strlen($ending)).$ending;
        }

        return $candidate;
    }

    private function storeLogo(Request $request, string $field = 'logo'): string
    {
        $file = $request->file($field);
        $image = @getimagesize($file->getRealPath());
        if (! is_array($image) || ! in_array($image[2] ?? null, [IMAGETYPE_PNG, IMAGETYPE_JPEG], true)) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                $field => ['The uploaded file must be a valid PNG or JPEG image.'],
            ]);
        }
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

    private function defaultSettings(TemplateService $templateService, TemplateLayoutSettings $layoutSettings): array
    {
        $version = $templateService->getCurrentVersion();
        if ($version === null) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'start_from' => ['There is no active default template version to copy.'],
            ]);
        }

        return $layoutSettings->normalize(
            is_array($version->layout_settings_json) ? $version->layout_settings_json : [],
        );
    }

    private function renderEditor(
        TemplateDefinition $template,
        ?TemplateVersion $version,
        TemplateLayoutSettings $layoutSettings,
    ): Response {
        $settings = is_array($version?->layout_settings_json) ? $version->layout_settings_json : [];

        return Inertia::render('Admin/Templates/Edit', [
            'template' => [
                'id' => $template->id,
                'versionId' => $version?->id,
                'code' => $template->code,
                'name' => $template->name,
                'description' => $template->description,
                'version' => $version?->version_number,
                'isActiveVersion' => $version?->is_approved ?? false,
                'isDraft' => $version?->is_draft ?? false,
                'hasLogo' => $this->resolveLogoPath($settings) !== null,
                'layoutSettings' => $layoutSettings->normalize($settings),
                'versions' => $template->versions
                    ->sortByDesc('version_number')
                    ->values()
                    ->map(fn (TemplateVersion $item): array => [
                        'number' => $item->version_number,
                        'isCurrent' => $item->is_approved,
                        'createdAt' => $item->created_at?->toDateString(),
                        'creator' => $item->creator?->name,
                    ]),
            ],
            'defaultSettings' => app(\App\Services\TemplateStarter::class)->settings($layoutSettings),
            'starterSettings' => app(\App\Services\TemplateStarter::class)->settings($layoutSettings),
            'activeDefaultSettings' => null,
            'flash' => ['success' => session('success')],
        ]);
    }

    private function blankSettings(TemplateLayoutSettings $layoutSettings): array
    {
        $settings = app(\App\Services\TemplateStarter::class)->settings($layoutSettings);
        $settings['cover']['elements'] = [];
        $settings['inner']['elements'] = [];

        return $settings;
    }

    private function setCoverLogoAsset(array &$settings, string $path): void
    {
        if (! preg_match('/\Atemplate-logos\/([a-f0-9-]{36})\.(?:png|jpg|jpeg)\z/i', $path, $match)) {
            return;
        }
        foreach ($settings['cover']['elements'] ?? [] as &$element) {
            if (($element['id'] ?? null) === 'cover-logo' && ($element['type'] ?? null) === 'image') {
                $element['assetId'] = $match[1];
            }
        }
        unset($element);
    }

    private function setPreviewLogoAsset(array &$settings, string $assetId): void
    {
        foreach ($settings['cover']['elements'] ?? [] as &$element) {
            if (($element['type'] ?? null) === 'image') {
                $element['assetId'] = $assetId;
                break;
            }
        }
        unset($element);
    }

    private function assertCanvasAssetsExist(array $settings): void
    {
        foreach (['cover', 'inner'] as $canvas) {
            foreach ($settings[$canvas]['elements'] ?? [] as $element) {
                $assetId = ($element['type'] ?? null) === 'image' ? ($element['assetId'] ?? null) : null;
                if (! is_string($assetId)) {
                    continue;
                }
                if ($this->canvasAssetPath($assetId, $settings) === null) {
                    throw \Illuminate\Validation\ValidationException::withMessages([
                        "layout_settings_json.{$canvas}.elements" => ["Image asset {$assetId} is unavailable."],
                    ]);
                }
            }
        }
    }

    private function canvasImages(array $settings): array
    {
        $images = [];
        foreach (['cover', 'inner'] as $canvas) {
            foreach ($settings[$canvas]['elements'] ?? [] as $element) {
                if (($element['type'] ?? null) !== 'image' || ! is_string($element['assetId'] ?? null)) {
                    continue;
                }
                $assetId = $element['assetId'];
                if (isset($images[$assetId])) {
                    continue;
                }
                $path = $this->canvasAssetPath($assetId, $settings);
                if ($path === null) {
                    throw \Illuminate\Validation\ValidationException::withMessages([
                        "layout_settings_json.{$canvas}.elements" => ["Image asset {$assetId} is unavailable."],
                    ]);
                }
                $images[$assetId] = [
                    'path' => $path,
                    'ext' => strtolower(pathinfo($path, PATHINFO_EXTENSION)),
                ];
            }
        }

        return $images;
    }

    private function canvasAssetPath(string $assetId, array $settings): ?string
    {
        if ($assetId === 'uum-logo') {
            $path = storage_path('app/templates/uum_logo.png');

            return File::isFile($path) ? $path : null;
        }
        if (! preg_match('/\A[a-f0-9-]{36}\z/i', $assetId)) {
            return null;
        }
        $logoPath = $this->resolveLogoPath($settings);
        if ($logoPath !== null && pathinfo($logoPath, PATHINFO_FILENAME) === $assetId) {
            return Storage::disk('local')->path($logoPath);
        }

        return $this->findCanvasAssetPath($assetId);
    }

    private function findCanvasAssetPath(string $assetId): ?string
    {
        foreach (['png', 'jpg', 'jpeg'] as $extension) {
            $path = "template-logos/{$assetId}.{$extension}";
            if (Storage::disk('local')->exists($path)) {
                return Storage::disk('local')->path($path);
            }
        }

        return null;
    }

    private function usedTemplateVersionIds($versionIds): array
    {
        if ($versionIds->isEmpty()) {
            return [];
        }

        return collect()
            ->merge(DB::table('examination_revisions')
                ->whereIn('template_version_id', $versionIds)
                ->distinct()
                ->pluck('template_version_id'))
            ->merge(DB::table('render_requests')
                ->whereIn('template_version_id', $versionIds)
                ->distinct()
                ->pluck('template_version_id'))
            ->map(fn ($id): int => (int) $id)
            ->unique()
            ->all();
    }
}
