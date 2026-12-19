<?php

namespace App\Http\Controllers;

use App\Models\Examination;
use App\Models\GeneratedArtifact;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class AdminPaperController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('q', ''));
        $lecturerId = $request->integer('lecturer_id');
        $like = addcslashes($search, '\\%_');
        $courseColumns = array_flip(Schema::getColumnListing('courses'));
        $courseCode = isset($courseColumns['code']) ? 'code' : 'course_code';
        $courseTitle = isset($courseColumns['title']) ? 'title' : 'course_name';
        $completedSystemRender = static fn ($renderRequests) => $renderRequests
            ->where('status', 'completed')
            ->where('request_type', 'final_pdf')
            ->whereNotNull('template_version_id')
            ->whereHas('artifacts');
        $latestGeneratedAt = DB::table('generated_artifacts')
            ->join('render_requests', 'render_requests.id', '=', 'generated_artifacts.render_request_id')
            ->join('examination_revisions', 'examination_revisions.id', '=', 'render_requests.examination_revision_id')
            ->whereColumn('examination_revisions.examination_id', 'examinations.id')
            ->where('render_requests.status', 'completed')
            ->where('render_requests.request_type', 'final_pdf')
            ->whereNotNull('render_requests.template_version_id')
            ->selectRaw('MAX(generated_artifacts.created_at)');

        $papers = Examination::query()
            ->whereHas('creator.roles', fn ($roles) => $roles->where('name', 'lecturer'))
            ->whereHas('revisions.renderRequests', $completedSystemRender)
            ->with([
                'course:id,'.$courseCode.' as code,'.$courseTitle.' as title',
                'creator:id,name',
                'revisions.renderRequests' => fn ($renderRequests) => $completedSystemRender($renderRequests)
                    ->with([
                        'templateVersion:id,template_definition_id,version_number',
                        'templateVersion.templateDefinition:id,name',
                        'artifacts' => fn ($artifacts) => $artifacts->latest('id'),
                    ])
                    ->latest('id'),
            ])
            ->when($search !== '', function ($papers) use ($like, $courseCode, $courseTitle): void {
                $papers->where(function ($papers) use ($like, $courseCode, $courseTitle): void {
                    $papers->whereHas('course', fn ($course) => $course
                        ->where($courseCode, 'like', "%{$like}%")
                        ->orWhere($courseTitle, 'like', "%{$like}%"))
                        ->orWhere('title', 'like', "%{$like}%")
                        ->orWhereHas('creator', fn ($creator) => $creator
                            ->where('name', 'like', "%{$like}%"));
                });
            })
            ->when($lecturerId > 0, fn ($papers) => $papers->where('creator_id', $lecturerId))
            ->orderByDesc($latestGeneratedAt)
            ->orderByDesc('examinations.updated_at')
            ->orderByDesc('examinations.id')
            ->paginate(10)
            ->withQueryString()
            ->through(function (Examination $paper): array {
                $renderRequest = $paper->revisions
                    ->flatMap(fn ($revision) => $revision->renderRequests)
                    ->sortByDesc('id')
                    ->first(fn ($request): bool => $request->artifacts->isNotEmpty());
                $artifact = $renderRequest?->artifacts->first();
                $template = $renderRequest?->templateVersion;

                return [
                    'id' => $paper->id,
                    'courseCode' => $paper->course?->code,
                    'courseTitle' => $paper->course?->title,
                    'title' => $paper->title,
                    'creator' => $paper->creator?->name,
                    'templateName' => $template?->templateDefinition?->name,
                    'templateVersion' => $template?->version_number,
                    'examinationDate' => $paper->examination_date,
                    'status' => 'generated',
                    'lastGeneratedAt' => $artifact?->created_at?->toISOString(),
                    'pdfPreviewUrl' => $artifact
                        ? route('admin.papers.artifacts.download', ['artifact' => $artifact->id, 'inline' => 1])
                        : null,
                    'pdfDownloadUrl' => $artifact
                        ? route('admin.papers.artifacts.download', ['artifact' => $artifact->id])
                        : null,
                ];
            });

        $lecturers = User::query()
            ->whereHas('roles', fn ($roles) => $roles->where('name', 'lecturer'))
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('Admin/Papers/Index', [
            'papers' => $papers,
            'lecturers' => $lecturers,
            'filters' => [
                'q' => $search,
                'lecturer_id' => $lecturerId > 0 ? $lecturerId : null,
            ],
        ]);
    }

    public function downloadArtifact(Request $request, int $artifact)
    {
        $record = GeneratedArtifact::query()
            ->whereHas('renderRequest', fn ($query) => $query
                ->where('status', 'completed')
                ->where('request_type', 'final_pdf')
                ->whereNotNull('template_version_id'))
            ->findOrFail($artifact);
        $disk = Storage::disk($record->disk);
        abort_unless($disk->exists($record->file_path), 404);

        $filename = 'examination-paper-'.$record->id.'.pdf';
        $headers = [
            'Content-Type' => 'application/pdf',
            'Cache-Control' => 'private, no-store',
            'Content-Disposition' => ($request->boolean('inline') ? 'inline' : 'attachment').'; filename="'.$filename.'"',
        ];

        return response()->file($disk->path($record->file_path), $headers);
    }
}
