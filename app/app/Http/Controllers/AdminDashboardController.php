<?php

namespace App\Http\Controllers;

use App\Models\TemplateDefinition;
use App\Models\TemplateVersion;
use App\Services\TemplateService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class AdminDashboardController extends Controller
{
    public function __invoke(TemplateService $templateService): Response
    {
        $definition = TemplateDefinition::query()
            ->where('code', 'UUM-EXAM')
            ->with('versions.creator')
            ->first();
        $versions = $definition?->versions
            ->sortByDesc('version_number')
            ->values() ?? collect();
        $currentVersion = $definition
            ? $templateService->getActiveVersion($definition)
            : null;

        $latestArtifacts = DB::table('render_requests as rr')
            ->join('generated_artifacts as ga', 'ga.render_request_id', '=', 'rr.id')
            ->where('rr.status', 'completed')
            ->select('rr.template_version_id')
            ->selectRaw('MAX(ga.id) as artifact_id')
            ->groupBy('rr.template_version_id');
        $previewUrls = DB::table('template_versions as tv')
            ->joinSub($latestArtifacts, 'latest_artifact', 'latest_artifact.template_version_id', '=', 'tv.id')
            ->pluck('latest_artifact.artifact_id', 'tv.id')
            ->map(fn (int $artifactId): string => route('admin.papers.artifacts.download', [
                'artifact' => $artifactId,
                'inline' => 1,
            ]));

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

        $settings = collect($currentVersion?->layout_settings_json ?? [])
            ->filter(fn (mixed $value): bool => is_scalar($value) || $value === null)
            ->map(fn (mixed $value, string $key): array => [
                'label' => Str::headline($key),
                'value' => is_bool($value) ? ($value ? 'Yes' : 'No') : (string) ($value ?? ''),
            ])
            ->values();
        $trendStart = Carbon::today()->subDays(6);
        $generatedByDay = DB::table('generated_artifacts as ga')
            ->join('render_requests as rr', 'rr.id', '=', 'ga.render_request_id')
            ->join('examination_revisions as er', 'er.id', '=', 'rr.examination_revision_id')
            ->where('rr.status', 'completed')
            ->whereDate('ga.created_at', '>=', $trendStart)
            ->selectRaw('DATE(ga.created_at) as day, COUNT(DISTINCT er.examination_id) as total')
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
        $paperStatuses = DB::table('examinations')
            ->select('status')
            ->selectRaw('COUNT(*) as total')
            ->groupBy('status')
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

        return Inertia::render('Admin/Dashboard', [
            'summary' => [
                'templates' => TemplateDefinition::query()->count(),
                'courses' => DB::table('courses')->count(),
                'topics' => DB::table('topics')->count(),
                'clos' => DB::table('clos')->count(),
                'questions' => (clone $accessibleQuestions)->distinct('q.id')->count('q.id'),
                'lecturers' => (clone $accessibleQuestions)->distinct('q.author_id')->count('q.author_id'),
                'papersGenerated' => DB::table('examinations as e')
                    ->join('examination_revisions as er', 'er.examination_id', '=', 'e.id')
                    ->join('render_requests as rr', 'rr.examination_revision_id', '=', 'er.id')
                    ->join('generated_artifacts as ga', 'ga.render_request_id', '=', 'rr.id')
                    ->where('rr.status', 'completed')
                    ->distinct('e.id')
                    ->count('e.id'),
                'lastGeneratedAt' => DB::table('generated_artifacts as ga')
                    ->join('render_requests as rr', 'rr.id', '=', 'ga.render_request_id')
                    ->where('rr.status', 'completed')
                    ->max('ga.created_at'),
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
                'status' => $currentVersion
                    ? ($currentVersion->is_approved ? 'Approved' : 'Unapproved')
                    : null,
                'updatedAt' => $currentVersion?->created_at?->toDateString(),
                'editor' => $currentVersion?->creator?->name,
                'settings' => $settings,
                'previewUrl' => $currentVersion
                    ? $previewUrls->get($currentVersion->id)
                    : null,
                'versions' => $versions->map(fn (TemplateVersion $version): array => [
                    'id' => $version->id,
                    'number' => $version->version_number,
                    'status' => $version->is_approved ? 'Approved' : 'Unapproved',
                    'updatedAt' => $version->created_at?->toDateString(),
                    'editor' => $version->creator?->name,
                    'isCurrent' => $version->id === $currentVersion?->id,
                    'previewUrl' => $previewUrls->get($version->id),
                ])->all(),
            ] : null,
        ]);
    }
}
