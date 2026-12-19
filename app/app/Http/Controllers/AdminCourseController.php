<?php

namespace App\Http\Controllers;

use App\Models\Course;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class AdminCourseController extends Controller
{
    public function index(): Response
    {
        $columns = Schema::getColumnListing('courses');
        $codeColumn = $this->courseColumn($columns, 'code', 'course_code');
        $titleColumn = $this->courseColumn($columns, 'title', 'course_name');
        $hasDescription = in_array('description', $columns, true);
        $creditColumn = collect(Schema::getColumns('courses'))->firstWhere('name', 'credit');
        $requiresCredit = $creditColumn !== null
            && ! $creditColumn['nullable']
            && $creditColumn['default'] === null;

        $query = DB::table('courses')
            ->select([
                'courses.id',
                "courses.{$codeColumn} as code",
                "courses.{$titleColumn} as title",
            ]);

        if ($hasDescription) {
            $query->addSelect('courses.description');
        }

        $courses = $query
            ->when($creditColumn !== null, fn ($query) => $query->addSelect('courses.credit'))
            ->orderBy("courses.{$codeColumn}")
            ->paginate(10)
            ->withQueryString();

        $courseList = $courses->getCollection()
            ->map(function (object $course): array {
                $courseId = (int) $course->id;

                return [
                    'id' => $course->id,
                    'code' => $course->code,
                    'title' => $course->title,
                    'credit' => isset($course->credit) ? (int) $course->credit : null,
                    'description' => $course->description ?? null,
                    'topics' => Schema::hasTable('topics')
                        ? DB::table('topics')
                            ->where('course_id', $courseId)
                            ->orderBy('sequence_order')
                            ->orderBy('id')
                            ->get(['id', 'code', 'name', 'sequence_order'])
                        : [],
                    'clos' => Schema::hasTable('clos')
                        ? DB::table('clos')
                            ->where('course_id', $courseId)
                            ->orderBy('code')
                            ->get(['id', 'code', 'description'])
                        : [],
                ];
            });

        return Inertia::render('Admin/Courses/Index', [
            'courses' => [
                'data' => $courseList,
                'current_page' => $courses->currentPage(),
                'last_page' => $courses->lastPage(),
                'per_page' => $courses->perPage(),
                'from' => $courses->firstItem(),
                'to' => $courses->lastItem(),
                'total' => $courses->total(),
                'prev_page_url' => $courses->previousPageUrl(),
                'next_page_url' => $courses->nextPageUrl(),
            ],
            'courseFields' => [
                'hasDescription' => $hasDescription,
                'requiresCredit' => $requiresCredit,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $columns = Schema::getColumnListing('courses');
        $codeColumn = $this->courseColumn($columns, 'code', 'course_code');
        $titleColumn = $this->courseColumn($columns, 'title', 'course_name');
        $hasDepartment = in_array('department_id', $columns, true);
        $hasDescription = in_array('description', $columns, true);
        $creditColumn = collect(Schema::getColumns('courses'))->firstWhere('name', 'credit');
        $requiresCredit = $creditColumn !== null
            && ! $creditColumn['nullable']
            && $creditColumn['default'] === null;

        $rules = [
            'code' => ['required', 'string', 'max:50', Rule::unique('courses', $codeColumn)],
            'title' => ['required', 'string', 'max:255'],
        ];

        if ($hasDescription) {
            $rules['description'] = ['nullable', 'string'];
        }

        if ($hasDepartment) {
            $rules['department_id'] = ['nullable', 'integer', 'exists:departments,id'];
        }

        if ($requiresCredit) {
            $rules['credit'] = ['required', 'integer', 'min:1', 'max:99'];
        }

        $validated = $request->validate($rules);
        $course = [
            $codeColumn => $validated['code'],
            $titleColumn => $validated['title'],
        ];

        if ($hasDescription) {
            $course['description'] = $validated['description'] ?? null;
        }

        if ($hasDepartment) {
            $course['department_id'] = $validated['department_id'] ?? null;
        }

        if ($creditColumn !== null && array_key_exists('credit', $validated)) {
            $course['credit'] = $validated['credit'];
        }

        $timestamp = now();

        DB::table('courses')->insert($course + [
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);

        return redirect()->route('admin.courses.index')
            ->with('success', 'Course created successfully.');
    }

    public function destroy(int $courseId): RedirectResponse
    {
        $inUse = DB::transaction(function () use ($courseId): array {
            DB::table('courses')
                ->where('id', $courseId)
                ->lockForUpdate()
                ->firstOrFail();

            $references = [
                'course_offerings' => 'course offerings',
                'topics' => 'topics',
                'clos' => 'CLOs',
                'questions' => 'questions',
                'examinations' => 'examinations',
            ];

            $inUse = [];
            foreach ($references as $table => $label) {
                if (Schema::hasTable($table) && Schema::hasColumn($table, 'course_id')
                    && DB::table($table)->where('course_id', $courseId)->exists()) {
                    $inUse[] = $label;
                }
            }

            if ($inUse !== []) {
                return $inUse;
            }

            DB::table('courses')->where('id', $courseId)->delete();
            return [];
        });

        if ($inUse !== []) {
            return redirect()->route('admin.courses.index')
                ->with('error', 'This course cannot be deleted because it is linked to '
                    . implode(', ', $inUse) . '.');
        }

        return redirect()->route('admin.courses.index')
            ->with('success', 'Course deleted successfully.');
    }

    public function storeTopic(Request $request, int $courseId): RedirectResponse
    {
        $course = DB::table('courses')->where('id', $courseId)->firstOrFail();
        $validated = $request->validate([
            'code' => ['nullable', 'string', 'max:50'],
            'name' => ['required', 'string', 'max:255'],
            'sequence_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $sequenceOrder = $validated['sequence_order']
            ?? ((int) DB::table('topics')->where('course_id', $course->id)->max('sequence_order') + 1);
        $timestamp = now();

        DB::table('topics')->insert([
            'course_id' => $course->id,
            'code' => $validated['code'] ?? null,
            'name' => $validated['name'],
            'sequence_order' => $sequenceOrder,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);

        return redirect()->route('admin.courses.index')->with('success', 'Topic added successfully.');
    }

    public function destroyTopic(int $courseId, int $topicId): RedirectResponse
    {
        DB::table('courses')->where('id', $courseId)->firstOrFail();
        $topic = DB::table('topics')
            ->where('course_id', $courseId)
            ->where('id', $topicId)
            ->firstOrFail();

        $references = [];
        if (Schema::hasTable('question_revision_topics')
            && DB::table('question_revision_topics')->where('topic_id', $topic->id)->exists()) {
            $references[] = 'question revisions';
        }
        if (Schema::hasTable('collaboration_memberships')
            && DB::table('collaboration_memberships')->where('topic_id', $topic->id)->exists()) {
            $references[] = 'collaboration assignments';
        }

        if ($references !== []) {
            return redirect()->route('admin.courses.index')
                ->with('error', 'This topic cannot be deleted because it is linked to '
                    . implode(' and ', $references) . '.');
        }

        DB::table('topics')->where('id', $topic->id)->delete();

        return redirect()->route('admin.courses.index')->with('success', 'Topic deleted successfully.');
    }

    public function storeClo(Request $request, int $courseId): RedirectResponse
    {
        $course = DB::table('courses')->where('id', $courseId)->firstOrFail();
        $validated = $request->validate([
            'code' => [
                'required',
                'string',
                'max:50',
                Rule::unique('clos', 'code')->where('course_id', $course->id),
            ],
            'description' => ['required', 'string'],
        ]);
        $timestamp = now();

        DB::table('clos')->insert([
            'course_id' => $course->id,
            'code' => $validated['code'],
            'description' => $validated['description'],
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);

        return redirect()->route('admin.courses.index')->with('success', 'CLO added successfully.');
    }

    public function destroyClo(int $courseId, int $cloId): RedirectResponse
    {
        DB::table('courses')->where('id', $courseId)->firstOrFail();
        $clo = DB::table('clos')
            ->where('course_id', $courseId)
            ->where('id', $cloId)
            ->firstOrFail();

        if (Schema::hasTable('question_revision_clos')
            && DB::table('question_revision_clos')->where('clo_id', $clo->id)->exists()) {
            return redirect()->route('admin.courses.index')
                ->with('error', 'This CLO cannot be deleted because it is linked to question revisions.');
        }

        DB::table('clos')->where('id', $clo->id)->delete();

        return redirect()->route('admin.courses.index')->with('success', 'CLO deleted successfully.');
    }

    /**
     * Resolve a logical course field to the available database column.
     *
     * @param  array<int, string>  $columns
     */
    private function courseColumn(array $columns, string $current, string $legacy): string
    {
        foreach ([$current, $legacy] as $column) {
            if (in_array($column, $columns, true)) {
                return $column;
            }
        }

        throw new \RuntimeException("The courses table is missing the required {$current} column.");
    }

}
