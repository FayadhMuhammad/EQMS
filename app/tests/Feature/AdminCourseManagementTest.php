<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Department;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminCourseManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $role = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $this->admin = User::create([
            'name' => 'courseadmin',
            'email' => 'course.admin@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $this->admin->id, 'role_id' => $role->id]);
    }

    public function test_admin_can_create_course_and_it_is_available_to_the_lecturer_form(): void
    {
        $department = Department::create([
            'code' => 'CS',
            'name' => 'Computer Science',
        ]);

        $this->actingAs($this->admin)
            ->post('/admin/courses', [
                'code' => 'CS101',
                'title' => 'Introduction to Computing',
                'description' => 'Foundational computing course.',
                'department_id' => $department->id,
            ])
            ->assertRedirect('/admin/courses')
            ->assertSessionHas('success', 'Course created successfully.');

        $course = Course::query()->where('code', 'CS101')->firstOrFail();
        $this->assertSame($department->id, $course->department_id);
        $this->assertDatabaseCount('topics', 0);
        $this->assertDatabaseCount('clos', 0);

        $this->get('/admin/courses')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Courses/Index')
                ->missing('departments')
                ->where('courses.data.0.code', 'CS101')
                ->where('courses.data.0.title', 'Introduction to Computing')
                ->where('courses.data.0.topics', [])
                ->where('courses.data.0.clos', []));

        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $lecturer = User::create([
            'name' => 'courselecturer',
            'email' => 'course.lecturer@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $lecturer->id, 'role_id' => $lecturerRole->id]);

        $this->actingAs($lecturer)
            ->get('/lecturer/questions/create')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Lecturer/Examinations/Create')
                ->where('courses.0.id', $course->id)
                ->where('courses.0.code', 'CS101')
                ->where('courses.0.title', 'Introduction to Computing'));
    }

    public function test_course_list_is_paginated_ten_per_page(): void
    {
        for ($index = 1; $index <= 11; $index++) {
            Course::create([
                'code' => sprintf('PAGE%02d', $index),
                'title' => sprintf('Paginated course %02d', $index),
            ]);
        }

        $this->actingAs($this->admin)
            ->get('/admin/courses')
            ->assertInertia(fn (Assert $page) => $page
                ->where('courses.total', 11)
                ->where('courses.current_page', 1)
                ->where('courses.last_page', 2)
                ->where('courses.from', 1)
                ->where('courses.to', 10)
                ->has('courses.data', 10)
                ->where('courses.data.0.code', 'PAGE01')
                ->where('courses.next_page_url', route('admin.courses.index', ['page' => 2])));

        $this->get('/admin/courses?page=2')
            ->assertInertia(fn (Assert $page) => $page
                ->where('courses.current_page', 2)
                ->where('courses.from', 11)
                ->where('courses.to', 11)
                ->has('courses.data', 1)
                ->where('courses.data.0.code', 'PAGE11')
                ->where('courses.prev_page_url', route('admin.courses.index', ['page' => 1]))
                ->where('courses.next_page_url', null));
    }

    public function test_admin_can_create_course_without_optional_department(): void
    {
        $this->actingAs($this->admin)
            ->post('/admin/courses', [
                'code' => 'GEN101',
                'title' => 'General Studies',
                'description' => '',
                'department_id' => '',
            ])
            ->assertRedirect('/admin/courses');

        $this->assertDatabaseHas('courses', [
            'code' => 'GEN101',
            'title' => 'General Studies',
            'department_id' => null,
            'description' => null,
        ]);
        $course = Course::query()->where('code', 'GEN101')->firstOrFail();
        $this->assertSame(0, DB::table('topics')->where('course_id', $course->id)->count());
        $this->assertSame(0, DB::table('clos')->where('course_id', $course->id)->count());
    }

    public function test_course_creation_validates_duplicate_codes_and_invalid_department(): void
    {
        Course::create(['code' => 'DUP101', 'title' => 'Existing Course']);

        $this->actingAs($this->admin)
            ->from('/admin/courses')
            ->post('/admin/courses', [
                'code' => 'DUP101',
                'title' => 'Duplicate Course',
                'department_id' => '',
            ])
            ->assertRedirect('/admin/courses')
            ->assertSessionHasErrors('code');

        $this->post('/admin/courses', [
            'code' => 'VALID101',
            'title' => 'Course with Invalid Department',
            'department_id' => 999999,
        ])
            ->assertRedirect('/admin/courses')
            ->assertSessionHasErrors('department_id');

        $this->assertDatabaseCount('courses', 1);
    }

    public function test_admin_can_delete_a_course_without_linked_academic_data(): void
    {
        $course = Course::create(['code' => 'DEL101', 'title' => 'Temporary Course']);

        $this->actingAs($this->admin)
            ->delete("/admin/courses/{$course->id}")
            ->assertRedirect('/admin/courses')
            ->assertSessionHas('success', 'Course deleted successfully.');

        $this->assertDatabaseMissing('courses', ['id' => $course->id]);
    }

    public function test_course_with_questions_cannot_be_deleted(): void
    {
        $course = Course::create(['code' => 'USED101', 'title' => 'Used Course']);
        DB::table('questions')->insert([
            'course_id' => $course->id,
            'author_id' => $this->admin->id,
            'status' => 'draft',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->actingAs($this->admin)
            ->delete("/admin/courses/{$course->id}")
            ->assertRedirect('/admin/courses')
            ->assertSessionHas('error', 'This course cannot be deleted because it is linked to questions.');

        $this->assertDatabaseHas('courses', ['id' => $course->id]);
    }

    public function test_admin_can_manage_course_topics_and_clos_inline(): void
    {
        $course = Course::create(['code' => 'INLINE101', 'title' => 'Inline Management']);

        $this->actingAs($this->admin)
            ->post("/admin/courses/{$course->id}/topics", [
                'code' => 'TOPIC1',
                'name' => 'Foundations',
            ])
            ->assertRedirect('/admin/courses')
            ->assertSessionHas('success', 'Topic added successfully.');

        $topic = DB::table('topics')->where('course_id', $course->id)->first();
        $this->assertNotNull($topic);
        $this->assertSame(1, (int) $topic->sequence_order);

        $this->post("/admin/courses/{$course->id}/topics", [
            'name' => 'Advanced concepts',
            'sequence_order' => 4,
        ])->assertRedirect('/admin/courses');
        $this->assertDatabaseHas('topics', [
            'course_id' => $course->id,
            'name' => 'Advanced concepts',
            'sequence_order' => 4,
        ]);

        $this->post("/admin/courses/{$course->id}/clos", [
            'code' => 'CLO1',
            'description' => 'Apply core concepts.',
        ])->assertRedirect('/admin/courses')
            ->assertSessionHas('success', 'CLO added successfully.');

        $clo = DB::table('clos')->where('course_id', $course->id)->first();
        $this->assertNotNull($clo);

        $this->get('/admin/courses')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('courses.data.0.topics.0.name', 'Foundations')
                ->where('courses.data.0.clos.0.code', 'CLO1'));

        $this->delete("/admin/courses/{$course->id}/topics/{$topic->id}")
            ->assertRedirect('/admin/courses')
            ->assertSessionHas('success', 'Topic deleted successfully.');
        $this->delete("/admin/courses/{$course->id}/clos/{$clo->id}")
            ->assertRedirect('/admin/courses')
            ->assertSessionHas('success', 'CLO deleted successfully.');

        $this->assertDatabaseMissing('topics', ['id' => $topic->id]);
        $this->assertDatabaseMissing('clos', ['id' => $clo->id]);
    }

    public function test_topic_and_clo_linked_to_questions_cannot_be_deleted(): void
    {
        $course = Course::create(['code' => 'LINKED101', 'title' => 'Linked Course']);
        $topicId = DB::table('topics')->insertGetId([
            'course_id' => $course->id,
            'code' => 'T1',
            'name' => 'Linked Topic',
            'sequence_order' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $cloId = DB::table('clos')->insertGetId([
            'course_id' => $course->id,
            'code' => 'CLO1',
            'description' => 'Linked CLO',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $questionId = DB::table('questions')->insertGetId([
            'course_id' => $course->id,
            'author_id' => $this->admin->id,
            'status' => 'draft',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $revisionId = DB::table('question_revisions')->insertGetId([
            'question_id' => $questionId,
            'revision_number' => 1,
            'prompt_text' => 'A linked question',
            'default_marks' => 1,
            'created_by' => $this->admin->id,
            'created_at' => now(),
        ]);
        DB::table('question_revision_topics')->insert([
            'question_revision_id' => $revisionId,
            'topic_id' => $topicId,
        ]);
        DB::table('question_revision_clos')->insert([
            'question_revision_id' => $revisionId,
            'clo_id' => $cloId,
        ]);

        $this->actingAs($this->admin)
            ->delete("/admin/courses/{$course->id}/topics/{$topicId}")
            ->assertSessionHas('error', 'This topic cannot be deleted because it is linked to question revisions.');
        $this->delete("/admin/courses/{$course->id}/clos/{$cloId}")
            ->assertSessionHas('error', 'This CLO cannot be deleted because it is linked to question revisions.');

        $this->assertDatabaseHas('topics', ['id' => $topicId]);
        $this->assertDatabaseHas('clos', ['id' => $cloId]);
    }

    public function test_delete_course_is_restricted_to_admins(): void
    {
        $course = Course::create(['code' => 'AUTH101', 'title' => 'Protected Course']);
        $this->delete("/admin/courses/{$course->id}")->assertRedirect('/login');
        $this->assertDatabaseHas('courses', ['id' => $course->id]);
    }

    public function test_non_admin_and_guest_cannot_access_course_management(): void
    {
        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $lecturer = User::create([
            'name' => 'courselecturer',
            'email' => 'course.lecturer@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $lecturer->id, 'role_id' => $lecturerRole->id]);

        $this->get('/admin/courses')->assertRedirect('/login');
        $this->post('/admin/courses', [])->assertRedirect('/login');
        $course = Course::create(['code' => 'AUTH101', 'title' => 'Protected Course']);
        $this->delete("/admin/courses/{$course->id}")->assertRedirect('/login');
        $this->post("/admin/courses/{$course->id}/topics", [])->assertRedirect('/login');
        $this->post("/admin/courses/{$course->id}/clos", [])->assertRedirect('/login');
        $this->delete("/admin/courses/{$course->id}/topics/1")->assertRedirect('/login');
        $this->delete("/admin/courses/{$course->id}/clos/1")->assertRedirect('/login');

        $this->actingAs($lecturer)->get('/admin/courses')->assertForbidden();
        $this->post('/admin/courses', [])->assertForbidden();
        $this->delete("/admin/courses/{$course->id}")->assertForbidden();
        $this->post("/admin/courses/{$course->id}/topics", [])->assertForbidden();
        $this->post("/admin/courses/{$course->id}/clos", [])->assertForbidden();
        $this->delete("/admin/courses/{$course->id}/topics/1")->assertForbidden();
        $this->delete("/admin/courses/{$course->id}/clos/1")->assertForbidden();

        $this->assertDatabaseCount('courses', 1);
    }
}
