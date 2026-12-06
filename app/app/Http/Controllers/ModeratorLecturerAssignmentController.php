<?php

namespace App\Http\Controllers;

use App\Models\Course;
use App\Models\LecturerAssignment;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ModeratorLecturerAssignmentController extends Controller
{
    public function index(): Response
    {
        $courseColumns = $this->courseColumns();
        $courses = Course::query()
            ->orderBy($courseColumns['code'])
            ->get(['id', $courseColumns['code'], $courseColumns['title']])
            ->map(fn (Course $course): array => [
                'id' => $course->id,
                'code' => $course->getAttribute($courseColumns['code']),
                'title' => $course->getAttribute($courseColumns['title']),
            ]);

        $lecturers = User::query()
            ->where('status', 'active')
            ->whereHas('roles', fn ($query) => $query->where('name', 'lecturer'))
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn (User $lecturer): array => [
                'id' => $lecturer->id,
                'name' => $lecturer->name,
            ]);

        $assignments = LecturerAssignment::query()
            ->with(['lecturer:id,name', 'course'])
            ->latest('created_at')
            ->get()
            ->map(fn (LecturerAssignment $assignment): array => [
                'id' => $assignment->id,
                'lecturer' => $assignment->lecturer?->name ?? 'Lecturer unavailable',
                'courseCode' => $assignment->course?->getAttribute($courseColumns['code']),
                'courseTitle' => $assignment->course?->getAttribute($courseColumns['title']),
                'examType' => $assignment->exam_type,
                'instructions' => $assignment->instructions,
                'dueAt' => $assignment->due_at?->format('Y-m-d'),
                'status' => $assignment->status,
            ]);

        return Inertia::render('Moderator/Assignments', [
            'courses' => $courses,
            'lecturers' => $lecturers,
            'assignments' => $assignments,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'lecturerId' => ['required', 'integer', 'exists:users,id'],
            'courseId' => ['required', 'integer', 'exists:courses,id'],
            'examType' => ['required', 'string', 'max:100'],
            'instructions' => ['required', 'string', 'min:3', 'max:10000'],
            'dueAt' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:today'],
        ]);

        $lecturer = User::query()
            ->whereKey($validated['lecturerId'])
            ->where('status', 'active')
            ->first();
        if (! $lecturer || ! $lecturer->isLecturer()) {
            throw ValidationException::withMessages([
                'lecturerId' => 'Select an active Lecturer account.',
            ]);
        }

        LecturerAssignment::query()->create([
            'title' => $validated['examType'],
            'lecturer_id' => $lecturer->id,
            'assigned_by' => $request->user()->id,
            'course_id' => $validated['courseId'],
            'exam_type' => $validated['examType'],
            'instructions' => $validated['instructions'],
            'due_at' => $validated['dueAt'] ?? null,
            'status' => 'assigned',
        ]);

        return redirect()->route('moderator.assignments.index')
            ->with('success', 'Assignment sent to the Lecturer.');
    }

    /**
     * @return array{code: string, title: string}
     */
    private function courseColumns(): array
    {
        return [
            'code' => Schema::hasColumn('courses', 'code') ? 'code' : 'course_code',
            'title' => Schema::hasColumn('courses', 'title') ? 'title' : 'course_name',
        ];
    }
}
