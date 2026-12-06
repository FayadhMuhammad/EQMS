<?php

namespace App\Http\Controllers;

use App\Models\LecturerAssignment;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class LecturerDashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $courseCodeColumn = Schema::hasColumn('courses', 'code') ? 'code' : 'course_code';
        $courseTitleColumn = Schema::hasColumn('courses', 'title') ? 'title' : 'course_name';
        $assignments = LecturerAssignment::query()
            ->where('lecturer_id', $user->id)
            ->with(['course', 'examination'])
            ->orderByRaw("CASE WHEN status IN ('assigned', 'in_progress', 'revision_requested') THEN 0 WHEN status = 'submitted' THEN 1 WHEN status = 'completed' THEN 2 ELSE 3 END")
            ->orderByRaw('CASE WHEN due_at IS NULL THEN 1 ELSE 0 END')
            ->orderBy('due_at')
            ->latest('created_at')
            ->get();

        $activeAssignments = $assignments->filter(
            fn (LecturerAssignment $assignment): bool => in_array(
                $assignment->status,
                ['assigned', 'in_progress', 'revision_requested'],
                true,
            ),
        );
        $today = Carbon::today();
        $dueSoonCount = $activeAssignments->filter(function (LecturerAssignment $assignment) use ($today): bool {
            $dueAt = $assignment->due_at?->format('Y-m-d');

            return $dueAt !== null
                && $dueAt >= $today->toDateString()
                && $dueAt <= $today->copy()->addDays(7)->toDateString();
        })->count();

        $assignmentCards = $assignments
            ->map(function (LecturerAssignment $assignment) use ($courseCodeColumn, $courseTitleColumn): array {
                $paper = $assignment->examination;
                if ($paper && (
                    (int) $paper->creator_id !== (int) $assignment->lecturer_id
                    || (int) $paper->course_id !== (int) $assignment->course_id
                )) {
                    $paper = null;
                }

                return [
                    'id' => $assignment->id,
                    'courseCode' => $assignment->course?->getAttribute($courseCodeColumn),
                    'courseTitle' => $assignment->course?->getAttribute($courseTitleColumn),
                    'examType' => $assignment->exam_type,
                    'dueAt' => $assignment->due_at?->format('Y-m-d'),
                    'status' => $assignment->status,
                    'paperId' => $paper?->id,
                    'instructions' => $assignment->instructions,
                ];
            })
            ->values();

        return Inertia::render('Lecturer/Dashboard', [
            'summary' => [
                'activeAssignments' => $activeAssignments->count(),
                'dueSoon' => $dueSoonCount,
                'submitted' => $assignments->where('status', 'submitted')->count(),
                'completed' => $assignments->where('status', 'completed')->count(),
                'questions' => $user->authoredQuestions()->where('status', '!=', 'deleted')->count(),
                'papers' => $user->createdExaminations()->count(),
            ],
            'assignments' => $assignmentCards,
            'flash' => [
                'success' => $request->session()->get('success'),
                'error' => $request->session()->get('error'),
            ],
        ]);
    }
}
