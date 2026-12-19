<?php

namespace App\Http\Controllers;

use App\Models\TemplateDefinition;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Services\TemplateLayoutSettings;
use App\Services\TemplateService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class AdminDashboardController extends Controller
{
    public function __invoke(TemplateService $templateService, TemplateLayoutSettings $layoutSettings): Response
    {
        $currentVersion = $templateService->getCurrentVersion();
        $definition = $currentVersion?->templateDefinition()->with('versions.creator')->first();
        $versions = $definition?->versions
            ->sortByDesc('version_number')
            ->values() ?? collect();

        $previewUrls = $definition
            ? $versions->mapWithKeys(fn (TemplateVersion $version): array => [
                $version->id => route('admin.templates.versions.preview', [
                    'template' => $definition->id,
                    'version' => $version->id,
                ]),
            ])
            : collect();

        $accessibleQuestions = DB::table('questions as q')
            ->join('question_revisions as qr', 'qr.id', '=', 'q.current_revision_id')
            ->join('courses as c', 'c.id', '=', 'q.course_id')
            ->join('users as u', 'u.id', '=', 'q.author_id')
            ->whereExists(fn ($query) => $query
                ->selectRaw('1')
                ->from('role_assignments as ra')
                ->join('roles as r', 'r.id', '=', 'ra.role_id')
                ->whereColumn('ra.user_id', 'q.author_id')
                ->where('r.name', 'lecturer'));

        $savedSettings = is_array($currentVersion?->layout_settings_json)
            ? $currentVersion->layout_settings_json
            : [];
        $normalizedSettings = $layoutSettings->normalize($savedSettings);
        $margins = $normalizedSettings['page']['margins'];
        $settings = collect([
            [
                'label' => 'Font',
                'value' => Str::headline($normalizedSettings['page']['font']).', '.$normalizedSettings['page']['fontSize'].' pt',
            ],
            [
                'label' => 'Margins',
                'value' => 'Top '.$margins['top'].' cm, Right '.$margins['right']." cm\nBottom ".$margins['bottom'].' cm, Left '.$margins['left'].' cm',
            ],
            [
                'label' => 'Line spacing',
                'value' => (string) $normalizedSettings['page']['lineSpacing'],
            ],
            [
                'label' => 'Answer space per mark',
                'value' => $normalizedSettings['page']['answerSpacePerMark'].' cm',
            ],
        ]);
        $trendStart = Carbon::today()->subDays(6);
        $generatedLecturerPapers = DB::table('examinations as e')
            ->join('users as u', 'u.id', '=', 'e.creator_id')
            ->join('role_assignments as ra', 'ra.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ra.role_id')
            ->join('examination_revisions as er', 'er.examination_id', '=', 'e.id')
            ->join('render_requests as rr', 'rr.examination_revision_id', '=', 'er.id')
            ->join('generated_artifacts as ga', 'ga.render_request_id', '=', 'rr.id')
            ->where('r.name', 'lecturer')
            ->where('rr.status', 'completed')
            ->where('rr.request_type', 'final_pdf')
            ->whereNotNull('rr.template_version_id');
        $generatedByDay = (clone $generatedLecturerPapers)
            ->whereDate('ga.created_at', '>=', $trendStart)
            ->selectRaw('DATE(ga.created_at) as day, COUNT(DISTINCT e.id) as total')
            ->groupBy('day')
            ->pluck('total', 'day');
        $generatedTrend = collect(range(0, 6))->map(function (int $offset) use ($trendStart, $generatedByDay): array {
            $day = $trendStart->copy()->addDays($offset);

            return [
                'label' => $day->format('D'),
                'date' => $day->toDateString(),
                'value' => (int) ($generatedByDay->get($day->toDateString()) ?? 0),
            ];
        })->all();
        $paperStatuses = (clone $generatedLecturerPapers)
            ->select('e.status')
            ->selectRaw('COUNT(DISTINCT e.id) as total')
            ->groupBy('e.status')
            ->orderByDesc('total')
            ->get()
            ->map(fn (object $row): array => [
                'label' => Str::headline((string) $row->status),
                'value' => (int) $row->total,
            ])->all();
        $courseCodeColumn = Schema::hasColumn('courses', 'code') ? 'code' : 'course_code';
        $questionsByCourse = (clone $accessibleQuestions)
            ->select("c.{$courseCodeColumn} as course_code")
            ->selectRaw('COUNT(DISTINCT q.id) as total')
            ->groupBy('c.id', "c.{$courseCodeColumn}")
            ->orderByDesc('total')
            ->limit(6)
            ->get()
            ->map(fn (object $row): array => [
                'label' => (string) $row->course_code,
                'value' => (int) $row->total,
            ])->all();

        $pendingModerators = User::query()
            ->where('status', 'pending_activation')
            ->whereHas('roles', fn ($query) => $query->where('name', 'moderator'))
            ->orderBy('created_at')
            ->get(['id', 'name', 'email', 'created_at'])
            ->map(fn (User $user): array => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'registeredAt' => $user->created_at?->toISOString(),
            ]);

        return Inertia::render('Admin/Dashboard', [
            'pendingModerators' => $pendingModerators,
            'summary' => [
                'templates' => TemplateDefinition::query()->count(),
                'courses' => DB::table('courses')->count(),
                'topics' => DB::table('topics')->count(),
                'clos' => DB::table('clos')->count(),
                'questions' => (clone $accessibleQuestions)->distinct('q.id')->count('q.id'),
                'lecturers' => (clone $accessibleQuestions)->distinct('q.author_id')->count('q.author_id'),
                'papersGenerated' => (clone $generatedLecturerPapers)
                    ->distinct('e.id')
                    ->count('e.id'),
                'lastGeneratedAt' => (clone $generatedLecturerPapers)->max('ga.created_at'),
            ],
            'analytics' => [
                'generatedTrend' => $generatedTrend,
                'paperStatuses' => $paperStatuses,
                'questionsByCourse' => $questionsByCourse,
            ],
            'template' => $definition ? [
                'id' => $definition->id,
                'name' => $definition->name,
                'version' => $currentVersion?->version_number,
                'status' => $currentVersion ? 'Current' : null,
                'updatedAt' => $currentVersion?->created_at?->toDateString(),
                'editor' => $currentVersion?->creator?->name,
                'settings' => $settings,
                'previewUrl' => $currentVersion
                    ? $previewUrls->get($currentVersion->id)
                    : null,
                'versions' => $versions->map(fn (TemplateVersion $version): array => [
                    'id' => $version->id,
                    'number' => $version->version_number,
                    'updatedAt' => $version->created_at?->toDateString(),
                    'editor' => $version->creator?->name,
                    'isCurrent' => $version->id === $currentVersion?->id,
                    'previewUrl' => $previewUrls->get($version->id),
                ])->all(),
            ] : null,
        ]);
    }
}
