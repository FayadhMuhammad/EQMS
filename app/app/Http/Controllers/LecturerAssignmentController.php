<?php

namespace App\Http\Controllers;

use App\Models\LecturerAssignment;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class LecturerAssignmentController extends Controller
{
    public function start(Request $request, int $assignment): RedirectResponse
    {
        $task = LecturerAssignment::query()
            ->where('lecturer_id', $request->user()->id)
            ->findOrFail($assignment);

        if ($task->examination_id !== null) {
            $paper = $task->examination()
                ->where('creator_id', $request->user()->id)
                ->where('course_id', $task->course_id)
                ->firstOrFail();

            return redirect()->route('lecturer.exam-papers.edit', $paper->id);
        }

        abort_unless(in_array($task->status, ['assigned', 'in_progress'], true), 409);

        if ($task->status === 'assigned') {
            $task->update(['status' => 'in_progress']);
        }

        return redirect()->route('lecturer.exam-papers.create', ['assignment' => $task->id]);
    }
}
