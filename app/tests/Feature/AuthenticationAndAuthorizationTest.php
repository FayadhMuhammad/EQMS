<?php

namespace Tests\Feature;

use App\Models\PersonalSetting;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\User;
use App\Notifications\ModeratorAccountActivated;
use App\Notifications\ModeratorAccountRejected;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class AuthenticationAndAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        RateLimiter::clear('testuser|127.0.0.1');
        RateLimiter::clear('test@example.com|127.0.0.1');
    }

    public function test_login_screen_renders_successfully(): void
    {
        $response = $this->withHeaders([
            'X-Inertia' => 'true',
            'X-Inertia-Version' => '',
            'Accept' => 'application/json',
        ])->get('/login');

        $response->assertOk()
            ->assertJsonPath('component', 'Auth/Login');
    }

    public function test_moderator_approval_login_link_can_open_login_and_switch_accounts(): void
    {
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);
        $admin = User::create([
            'name' => 'switchaccountadmin',
            'email' => 'switch.account.admin@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $admin->id, 'role_id' => $adminRole->id]);
        $moderator = User::create([
            'name' => 'approvedmoderator',
            'email' => 'approved.moderator@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $moderator->id, 'role_id' => $moderatorRole->id]);

        $this->actingAs($admin)
            ->get('/login?switch_account=1', [
                'X-Inertia' => 'true',
                'X-Inertia-Version' => '',
                'Accept' => 'application/json',
            ])
            ->assertOk()
            ->assertJsonPath('component', 'Auth/Login')
            ->assertJsonPath('props.switchAccount', true);

        $this->post('/login/switch-account', [
            'username' => $moderator->email,
            'password' => 'CorrectPassword123!',
        ])->assertRedirect('/moderator/assignments');

        $this->assertAuthenticatedAs($moderator);
    }

    public function test_browser_auth_pages_redirect_to_the_next_frontend(): void
    {
        $frontend = rtrim((string) config('app.url'), '/');

        $this->get('/login')
            ->assertRedirect($frontend . '/login')
            ->assertHeaderContains('Cache-Control', 'no-store');

        $this->get('/register')
            ->assertRedirect($frontend . '/register');

        $this->get('/forgot-password')
            ->assertRedirect($frontend . '/forgot-password');
    }

    public function test_frontend_csrf_bootstrap_returns_the_active_session_token(): void
    {
        $response = $this->getJson('/csrf-token');

        $response->assertOk()
            ->assertJsonStructure(['token', 'version']);
        $this->assertSame(session()->token(), $response->json('token'));
    }

    public function test_next_page_requests_render_without_a_separate_version_bootstrap(): void
    {
        config(['app.asset_url' => 'https://assets.example.test']);

        $this->withHeaders([
            'X-Inertia' => 'true',
            'X-EQMS-Next-Page' => '1',
            'Accept' => 'text/html, application/xhtml+xml',
        ])->get('/')
            ->assertOk()
            ->assertJsonPath('component', 'Landing');
    }

    public function test_guest_homepage_renders_the_public_eqms_landing_page(): void
    {
        $this->withHeaders([
            'X-Inertia' => 'true',
            'X-Inertia-Version' => '',
            'Accept' => 'application/json',
        ])
            ->get('/')
            ->assertOk()
            ->assertJsonPath('component', 'Landing');
    }

    public function test_browser_homepage_redirects_to_the_next_frontend_without_caching(): void
    {
        $this->get('/')
            ->assertRedirect(config('app.url'))
            ->assertHeaderContains('Cache-Control', 'no-store');
    }

    public function test_active_user_can_authenticate_with_valid_username_and_password(): void
    {
        $user = User::create([
            'name' => 'activelecturer',
            'email' => 'lecturer@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);

        $response = $this->post('/login', [
            'username' => 'activelecturer',
            'password' => 'CorrectPassword123!',
        ]);

        $response->assertRedirect('/welcome');
        $this->assertAuthenticatedAs($user);
    }

    public function test_login_with_remember_enabled_persists_a_remember_token(): void
    {
        $user = User::create([
            'name' => 'rememberedlecturer',
            'email' => 'remembered@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);

        $response = $this->post('/login', [
            'username' => 'rememberedlecturer',
            'password' => 'CorrectPassword123!',
            'remember' => true,
        ]);

        $response->assertRedirect('/welcome');
        $this->assertAuthenticatedAs($user);
        $this->assertNotEmpty($user->fresh()->remember_token);
    }

    public function test_active_user_can_authenticate_with_case_insensitive_username(): void
    {
        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $user = User::create([
            'name' => 'fayadh',
            'email' => 'fayadh@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $lecturerRole->id]);

        $response = $this->post('/login', [
            'username' => 'Fayadh',
            'password' => 'CorrectPassword123!',
            'role' => 'lecturer',
        ]);

        $response->assertRedirect('/lecturer/dashboard');
        $this->assertAuthenticatedAs($user);
    }

    public function test_active_user_can_authenticate_using_email(): void
    {
        $user = User::create([
            'name' => 'janedoe',
            'email' => 'jane.doe@example.edu',
            'password' => Hash::make('Password12345'),
            'status' => 'active',
        ]);

        $response = $this->post('/login', [
            'username' => 'jane.doe@example.edu',
            'password' => 'Password12345',
        ]);

        $response->assertRedirect('/welcome');
        $this->assertAuthenticatedAs($user);
    }

    public function test_active_user_can_authenticate_with_case_insensitive_email(): void
    {
        $user = User::create([
            'name' => 'janedoe',
            'email' => 'jane.doe@example.edu',
            'password' => Hash::make('Password12345'),
            'status' => 'active',
        ]);

        $response = $this->post('/login', [
            'username' => 'JANE.DOE@EXAMPLE.EDU',
            'password' => 'Password12345',
        ]);

        $response->assertRedirect('/welcome');
        $this->assertAuthenticatedAs($user);
    }

    public function test_lecturer_sign_in_redirects_to_the_dashboard(): void
    {
        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $user = User::create([
            'name' => 'lecturerdashboarduser',
            'email' => 'lecturer.dashboard@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $lecturerRole->id]);

        $response = $this->post('/login', [
            'username' => 'lecturerdashboarduser',
            'password' => 'CorrectPassword123!',
        ]);

        $response->assertRedirect('/lecturer/dashboard');
        $this->assertAuthenticatedAs($user);
    }

    public function test_admin_sign_in_redirects_to_the_admin_dashboard_without_a_role_selection(): void
    {
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $user = User::create([
            'name' => 'adminloginuser',
            'email' => 'admin.login@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $adminRole->id]);

        $response = $this->post('/login', [
            'username' => 'adminloginuser',
            'password' => 'CorrectPassword123!',
        ]);

        $response->assertRedirect('/admin/dashboard');
        $this->assertAuthenticatedAs($user);
    }

    public function test_active_admin_is_redirected_to_the_admin_dashboard_from_the_landing_page(): void
    {
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $user = User::create([
            'name' => 'activeadmin',
            'email' => 'active.admin@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $adminRole->id]);

        $this->actingAs($user)
            ->withHeaders([
                'X-Inertia' => 'true',
                'X-Inertia-Version' => '',
                'Accept' => 'application/json',
            ])
            ->get('/')
            ->assertRedirect(route('admin.dashboard'));
    }

    public function test_login_redirects_by_assigned_role_and_ignores_submitted_role(): void
    {
        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $user = User::create([
            'name' => 'rolecheckuser',
            'email' => 'role.check@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $lecturerRole->id]);

        $response = $this->post('/login', [
            'username' => 'rolecheckuser',
            'password' => 'CorrectPassword123!',
            'role' => 'admin',
        ]);

        $response->assertRedirect('/lecturer/dashboard');
        $this->assertAuthenticatedAs($user);
    }

    public function test_moderator_sign_in_redirects_to_lecturer_assignments_without_a_role_selection(): void
    {
        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);
        $user = User::create([
            'name' => 'moderatorloginuser',
            'email' => 'moderator.login@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $moderatorRole->id]);

        $this->post('/login', [
            'username' => 'moderatorloginuser',
            'password' => 'CorrectPassword123!',
        ])
            ->assertRedirect('/moderator/assignments');
        $this->assertAuthenticatedAs($user);
    }

    public function test_lecturer_dashboard_displays_and_preserves_question_privacy(): void
    {
        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $user = User::create([
            'name' => 'dashboardowner',
            'email' => 'dashboard.owner@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        $otherUser = User::create([
            'name' => 'otherlecturer',
            'email' => 'other.lecturer@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $lecturerRole->id]);
        RoleAssignment::create(['user_id' => $otherUser->id, 'role_id' => $lecturerRole->id]);

        $now = now();
        $courseId = DB::table('courses')->insertGetId([
            'code' => 'EQMS101',
            'title' => 'Assessment Design',
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        $examinationId = DB::table('examinations')->insertGetId([
            'course_id' => $courseId,
            'title' => 'Midterm assessment',
            'creator_id' => $user->id,
            'status' => 'draft',
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        $otherExaminationId = DB::table('examinations')->insertGetId([
            'course_id' => $courseId,
            'title' => 'Other lecturer assessment',
            'creator_id' => $otherUser->id,
            'status' => 'draft',
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        $revisionId = DB::table('examination_revisions')->insertGetId([
            'examination_id' => $examinationId,
            'revision_number' => 1,
            'created_by' => $user->id,
            'created_at' => $now,
        ]);
        $reviewCaseId = DB::table('review_cases')->insertGetId([
            'case_type' => 'examination',
            'target_examination_revision_id' => $revisionId,
            'status' => 'completed',
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('review_decisions')->insert([
            'review_case_id' => $reviewCaseId,
            'moderator_id' => $otherUser->id,
            'decision' => 'revision_requested',
            'is_private_note' => false,
            'created_at' => $now,
        ]);
        $otherRevisionId = DB::table('examination_revisions')->insertGetId([
            'examination_id' => $otherExaminationId,
            'revision_number' => 1,
            'created_by' => $otherUser->id,
            'created_at' => $now,
        ]);
        $privateReviewCaseId = DB::table('review_cases')->insertGetId([
            'case_type' => 'examination',
            'target_examination_revision_id' => $otherRevisionId,
            'status' => 'completed',
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('review_decisions')->insert([
            'review_case_id' => $privateReviewCaseId,
            'moderator_id' => $user->id,
            'decision' => 'approved',
            'is_private_note' => true,
            'created_at' => $now,
        ]);
        DB::table('questions')->insert([
            'course_id' => $courseId,
            'author_id' => $user->id,
            'status' => 'draft',
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('questions')->insert([
            'course_id' => $courseId,
            'author_id' => $otherUser->id,
            'status' => 'draft',
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('collaboration_memberships')->insert([
            'examination_id' => $examinationId,
            'user_id' => $user->id,
            'role' => 'collaborator',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->actingAs($user)
            ->get('/lecturer/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Lecturer/Dashboard')
                ->has('assignments', 0));

        $this->get('/lecturer/questions')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Lecturer/Questions/Index')
                ->where('auth.user.name', $user->name)
                ->has('questions.data', 1));
    }

    public function test_login_fails_with_invalid_password(): void
    {
        User::create([
            'name' => 'activeuser',
            'email' => 'active@example.edu',
            'password' => Hash::make('ValidPassword123'),
            'status' => 'active',
        ]);

        $response = $this->from('/login')->post('/login', [
            'username' => 'activeuser',
            'password' => 'WrongPassword',
        ]);

        $response->assertRedirect('/login');
        $response->assertSessionHasErrors('username');
        $this->assertGuest();
    }

    public function test_authenticated_user_can_change_password_with_current_password(): void
    {
        $user = User::create([
            'name' => 'passwordsettings',
            'email' => 'password.settings@example.edu',
            'password' => Hash::make('CurrentPass123!'),
            'status' => 'active',
        ]);

        $this->actingAs($user)
            ->from('/welcome')
            ->put('/settings/password', [
                'current_password' => 'CurrentPass123!',
                'password' => 'UpdatedPass456!',
                'password_confirmation' => 'UpdatedPass456!',
            ])
            ->assertRedirect('/welcome')
            ->assertSessionHas('success', 'Password updated successfully.');

        $this->assertTrue(Hash::check('UpdatedPass456!', $user->fresh()->password));
    }

    public function test_password_change_rejects_an_incorrect_current_password(): void
    {
        $user = User::create([
            'name' => 'passwordsettingswrong',
            'email' => 'password.settings.wrong@example.edu',
            'password' => Hash::make('CurrentPass123!'),
            'status' => 'active',
        ]);

        $this->actingAs($user)
            ->from('/welcome')
            ->put('/settings/password', [
                'current_password' => 'WrongPass123!',
                'password' => 'UpdatedPass456!',
                'password_confirmation' => 'UpdatedPass456!',
            ])
            ->assertRedirect('/welcome')
            ->assertSessionHasErrors('current_password');

        $this->assertTrue(Hash::check('CurrentPass123!', $user->fresh()->password));
    }

    public function test_login_fails_with_nonexistent_user(): void
    {
        $response = $this->from('/login')->post('/login', [
            'username' => 'nonexistent',
            'password' => 'SomePassword123',
        ]);

        $response->assertRedirect('/login');
        $response->assertSessionHasErrors('username');
        $this->assertGuest();
    }

    public function test_pending_activation_user_cannot_authenticate(): void
    {
        $user = User::create([
            'name' => 'pendinguser',
            'email' => 'pending@example.edu',
            'password' => Hash::make('ValidPassword123'),
            'status' => 'pending_activation',
        ]);

        $response = $this->from('/login')->post('/login', [
            'username' => 'pendinguser',
            'password' => 'ValidPassword123',
        ]);

        $response->assertRedirect('/login');
        $response->assertSessionHasErrors(['username']);
        $this->assertGuest();
        $this->assertFalse($user->isActive());
        $this->assertTrue($user->isPendingActivation());
    }

    public function test_suspended_user_cannot_authenticate(): void
    {
        User::create([
            'name' => 'suspendeduser',
            'email' => 'suspended@example.edu',
            'password' => Hash::make('ValidPassword123'),
            'status' => 'suspended',
        ]);

        $response = $this->from('/login')->post('/login', [
            'username' => 'suspendeduser',
            'password' => 'ValidPassword123',
        ]);

        $response->assertRedirect('/login');
        $response->assertSessionHasErrors('username');
        $this->assertGuest();
    }

    public function test_repeated_failed_login_attempts_are_throttled(): void
    {
        User::create([
            'name' => 'throttleuser',
            'email' => 'throttle@example.edu',
            'password' => Hash::make('CorrectPassword123'),
            'status' => 'active',
        ]);

        for ($i = 0; $i < 5; $i++) {
            $this->post('/login', [
                'username' => 'throttleuser',
                'password' => 'BadPassword',
            ]);
        }

        // 6th attempt should be blocked by rate limiter
        $response = $this->post('/login', [
            'username' => 'throttleuser',
            'password' => 'BadPassword',
        ]);

        $response->assertSessionHasErrors('username');
        $errors = session('errors')->get('username');
        $this->assertTrue(
            collect($errors)->contains(fn ($msg) => str_contains(strtolower($msg), 'too many') || str_contains(strtolower($msg), 'seconds'))
        );
    }

    public function test_authenticated_user_can_logout_and_session_is_invalidated(): void
    {
        $user = User::create([
            'name' => 'loggeduser',
            'email' => 'logged@example.edu',
            'password' => Hash::make('SecretPass123'),
            'status' => 'active',
        ]);

        $this->actingAs($user);
        $this->assertAuthenticatedAs($user);

        $response = $this->post('/logout');

        $response->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_logged_out_user_cannot_reopen_admin_page_using_browser_back_history(): void
    {
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $user = User::create([
            'name' => 'cacheadmin',
            'email' => 'cache.admin@example.edu',
            'password' => Hash::make('SecretPass123'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $adminRole->id]);

        $dashboardResponse = $this->actingAs($user)
            ->get('/admin/dashboard')
            ->assertOk()
            ->assertHeader('Pragma', 'no-cache')
            ->assertHeader('Expires', '0');
        $this->assertStringContainsString('no-store', (string) $dashboardResponse->headers->get('Cache-Control'));

        $logoutResponse = $this->post('/logout')->assertRedirect('/login');
        $this->assertStringContainsString('no-store', (string) $logoutResponse->headers->get('Cache-Control'));

        $this->get('/admin/dashboard')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_lecturer_self_registration_creates_active_user_eligible_for_immediate_login(): void
    {
        $response = $this->post('/register', [
            'username' => 'newlecturer',
            'email' => 'new.lecturer@example.edu',
            'password' => 'SecurePass123!',
            'password_confirmation' => 'SecurePass123!',
            'role' => 'lecturer',
        ]);

        $response->assertRedirect('/login');
        $response->assertSessionHas('status');

        $user = User::where('email', 'new.lecturer@example.edu')->first();
        $this->assertNotNull($user);
        $this->assertSame('newlecturer', $user->name);
        $this->assertSame('active', $user->status);
        $this->assertTrue($user->isActive());
        $this->assertTrue(Hash::check('SecurePass123!', $user->password));

        // Verify role assignment is strictly 'lecturer'
        $this->assertTrue($user->hasRole('lecturer'));
        $this->assertFalse($user->hasRole('admin'));
        $this->assertFalse($user->hasRole('moderator'));

        // Verify personal setting created
        $this->assertNotNull(PersonalSetting::where('user_id', $user->id)->first());

        // Verify immediate login succeeds with newly registered credentials
        $loginResponse = $this->post('/login', [
            'username' => 'newlecturer',
            'password' => 'SecurePass123!',
        ]);

        $loginResponse->assertRedirect('/lecturer/dashboard');
        $this->assertAuthenticatedAs($user);
    }

    public function test_registration_rejects_case_insensitive_duplicate_username(): void
    {
        User::create([
            'name' => 'existinglecturer',
            'email' => 'existing.lecturer@example.edu',
            'password' => Hash::make('SecurePass123!'),
            'status' => 'active',
        ]);

        $this->post('/register', [
            'username' => 'EXISTINGLECTURER',
            'email' => 'another.lecturer@example.edu',
            'password' => 'SecurePass123!',
            'password_confirmation' => 'SecurePass123!',
            'role' => 'lecturer',
        ])
            ->assertSessionHasErrors('username');

        $this->assertDatabaseMissing('users', ['email' => 'another.lecturer@example.edu']);
    }

    public function test_registration_rejects_attempt_to_self_register_as_admin(): void
    {
        $response = $this->post('/register', [
            'username' => 'hackeradmin',
            'email' => 'hacker@example.edu',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'role' => 'admin',
        ]);

        $response->assertSessionHasErrors('role');
        $this->assertDatabaseMissing('users', ['email' => 'hacker@example.edu']);
    }

    public function test_moderator_self_registration_waits_for_admin_approval(): void
    {
        $response = $this->post('/register', [
            'username' => 'hackermod',
            'email' => 'hackermod@example.edu',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'role' => 'moderator',
        ]);

        $response->assertRedirect('/login')
            ->assertSessionHas('status', 'Your Moderator access request has been submitted. We will email you when it is approved.');
        $user = User::where('email', 'hackermod@example.edu')->firstOrFail();
        $this->assertSame('pending_activation', $user->status);
        $this->assertTrue($user->hasRole('moderator'));
        $this->assertFalse($user->hasRole('lecturer'));

        $this->from('/login')->post('/login', [
            'username' => 'hackermod',
            'password' => 'Password123!',
        ])->assertRedirect('/login')
            ->assertSessionHasErrors([
                'username' => 'Your account is awaiting moderator approval. We will email you once it is approved.',
            ]);
        $this->assertGuest();
    }

    public function test_admin_can_activate_a_pending_moderator_application(): void
    {
        Notification::fake();

        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);
        $admin = User::create([
            'name' => 'moderatorapprovaladmin',
            'email' => 'moderator.approval.admin@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $admin->id, 'role_id' => $adminRole->id]);
        $moderator = User::create([
            'name' => 'pendingmoderator',
            'email' => 'pending.moderator@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'pending_activation',
        ]);
        RoleAssignment::create(['user_id' => $moderator->id, 'role_id' => $moderatorRole->id]);

        $this->actingAs($admin)
            ->get('/admin/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Admin/Dashboard')
                ->where('pendingModerators.0.id', $moderator->id));
        $this->post("/admin/moderators/{$moderator->id}/activate")
            ->assertRedirect('/admin/dashboard')
            ->assertSessionHas('success', 'Moderator account activated and an approval email was sent.');

        $this->assertSame('active', $moderator->fresh()->status);
        Notification::assertSentTo(
            $moderator,
            ModeratorAccountActivated::class,
            fn (ModeratorAccountActivated $notification, array $channels): bool => in_array('mail', $channels, true)
                && $notification->toMail($moderator)->actionUrl === route('login', ['switch_account' => 1])
        );
        $this->assertDatabaseMissing('users', [
            'id' => $moderator->id,
            'status' => 'pending_activation',
        ]);
    }

    public function test_admin_can_reject_a_pending_moderator_application_and_notify_by_email(): void
    {
        Notification::fake();

        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);
        $admin = User::create([
            'name' => 'moderatorrejectionadmin',
            'email' => 'moderator.rejection.admin@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $admin->id, 'role_id' => $adminRole->id]);
        $moderator = User::create([
            'name' => 'rejectedmoderator',
            'email' => 'rejected.moderator@example.edu',
            'password' => Hash::make('CorrectPassword123!'),
            'status' => 'pending_activation',
        ]);
        RoleAssignment::create(['user_id' => $moderator->id, 'role_id' => $moderatorRole->id]);

        $this->actingAs($admin)
            ->post("/admin/moderators/{$moderator->id}/reject")
            ->assertRedirect('/admin/dashboard')
            ->assertSessionHas('success', 'Moderator access request rejected and an email was sent.');

        $this->assertSame('rejected', $moderator->fresh()->status);
        Notification::assertSentTo(
            $moderator,
            ModeratorAccountRejected::class,
            fn (ModeratorAccountRejected $notification, array $channels): bool => in_array('mail', $channels, true)
                && $notification->toMail($moderator)->subject === 'Your EQMS Moderator access request was not approved'
        );

        $this->get('/admin/dashboard')
            ->assertInertia(fn ($page) => $page->has('pendingModerators', 0));

        $this->post('/logout');

        $this->from('/login')->post('/login', [
            'username' => 'rejected.moderator@example.edu',
            'password' => 'CorrectPassword123!',
        ])->assertSessionHasErrors([
            'username' => 'Your Moderator access request was not approved. Please check your email for details.',
        ]);
        $this->assertGuest();
    }

    public function test_unauthenticated_requests_to_protected_routes_are_redirected_or_rejected(): void
    {
        $response = $this->get('/welcome');
        $response->assertRedirect('/login');

        $jsonResponse = $this->getJson('/admin/dashboard');
        $jsonResponse->assertStatus(401);
    }

    public function test_role_based_authorization_allows_matching_roles(): void
    {
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);

        // Admin
        $admin = User::create([
            'name' => 'AdminUser',
            'email' => 'admin@example.edu',
            'password' => Hash::make('Password123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $admin->id, 'role_id' => $adminRole->id]);

        $this->actingAs($admin)
            ->get('/admin/dashboard')
            ->assertStatus(200)
            ->assertInertia(fn ($page) => $page->component('Admin/Dashboard'));

        // Lecturer
        $lecturer = User::create([
            'name' => 'LecturerUser',
            'email' => 'lecturer@example.edu',
            'password' => Hash::make('Password123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $lecturer->id, 'role_id' => $lecturerRole->id]);

        $this->actingAs($lecturer)
            ->get('/lecturer/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('Lecturer/Dashboard'));

        // Moderator
        $moderator = User::create([
            'name' => 'ModeratorUser',
            'email' => 'moderator@example.edu',
            'password' => Hash::make('Password123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $moderator->id, 'role_id' => $moderatorRole->id]);

        $this->actingAs($moderator)
            ->get('/moderator/dashboard')
            ->assertStatus(200)
            ->assertInertia(fn ($page) => $page
                ->component('Moderator/ReviewQueue')
                ->has('reviewCases', 0));
    }

    public function test_role_based_authorization_rejects_unauthorized_roles_with_403(): void
    {
        $lecturerRole = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $moderatorRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);

        $lecturer = User::create([
            'name' => 'OnlyLecturer',
            'email' => 'only.lecturer@example.edu',
            'password' => Hash::make('Password123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $lecturer->id, 'role_id' => $lecturerRole->id]);

        // Lecturer cannot access Admin dashboard
        $this->actingAs($lecturer)
            ->get('/admin/dashboard')
            ->assertStatus(403);

        // Lecturer cannot access Moderator dashboard
        $this->actingAs($lecturer)
            ->get('/moderator/dashboard')
            ->assertStatus(403);

        $moderator = User::create([
            'name' => 'OnlyModerator',
            'email' => 'only.mod@example.edu',
            'password' => Hash::make('Password123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $moderator->id, 'role_id' => $moderatorRole->id]);

        // Moderator cannot access Admin dashboard
        $this->actingAs($moderator)
            ->get('/admin/dashboard')
            ->assertStatus(403);
    }

    public function test_inactive_or_pending_user_cannot_access_protected_routes(): void
    {
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);

        $pendingAdmin = User::create([
            'name' => 'PendingAdmin',
            'email' => 'pending.admin@example.edu',
            'password' => Hash::make('Password123!'),
            'status' => 'pending_activation',
        ]);
        RoleAssignment::create(['user_id' => $pendingAdmin->id, 'role_id' => $adminRole->id]);

        // Inactive user hitting role route via JSON gets 403
        $this->actingAs($pendingAdmin)
            ->getJson('/admin/dashboard')
            ->assertStatus(403);

        // Hitting active middleware gets redirected to login with error
        $response = $this->actingAs($pendingAdmin)->get('/welcome');
        $response->assertRedirect('/login');
        $response->assertSessionHasErrors('email');
    }

    public function test_passwords_are_hashed_and_never_exposed_in_serialization(): void
    {
        $user = User::create([
            'name' => 'serialtest',
            'email' => 'serial@example.edu',
            'password' => Hash::make('SecretPlaintext!'),
            'status' => 'active',
        ]);

        $this->assertNotSame('SecretPlaintext!', $user->password);
        $this->assertTrue(str_starts_with($user->password, '$2y$'));

        $array = $user->toArray();
        $this->assertArrayNotHasKey('password', $array);
        $this->assertArrayNotHasKey('remember_token', $array);
    }

    public function test_handle_inertia_requests_shares_sanitized_user_props_without_secrets(): void
    {
        $role = Role::firstOrCreate(['name' => 'lecturer'], ['display_name' => 'Lecturer']);
        $user = User::create([
            'name' => 'sharetest',
            'email' => 'share@example.edu',
            'password' => Hash::make('SecretPass123'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $user->id, 'role_id' => $role->id]);

        $response = $this->actingAs($user)->get('/welcome');

        $response->assertStatus(200);
        $page = $response->viewData('page');
        $this->assertNotNull($page);
        $this->assertSame($user->id, $page['props']['auth']['user']['id']);
        $this->assertSame('sharetest', $page['props']['auth']['user']['name']);
        $this->assertSame('share@example.edu', $page['props']['auth']['user']['email']);
        $this->assertSame('active', $page['props']['auth']['user']['status']);
        $this->assertEquals(['lecturer'], $page['props']['auth']['user']['roles']);
        $this->assertArrayNotHasKey('password', $page['props']['auth']['user']);
        $this->assertArrayNotHasKey('remember_token', $page['props']['auth']['user']);
    }

    public function test_user_can_hold_multiple_roles_and_has_role_evaluates_all(): void
    {
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['display_name' => 'Admin']);
        $modRole = Role::firstOrCreate(['name' => 'moderator'], ['display_name' => 'Moderator']);

        $dualUser = User::create([
            'name' => 'dualuser',
            'email' => 'dual@example.edu',
            'password' => Hash::make('Password123!'),
            'status' => 'active',
        ]);

        RoleAssignment::create(['user_id' => $dualUser->id, 'role_id' => $adminRole->id]);
        RoleAssignment::create(['user_id' => $dualUser->id, 'role_id' => $modRole->id]);

        $this->assertTrue($dualUser->hasRole('admin'));
        $this->assertTrue($dualUser->hasRole('moderator'));
        $this->assertFalse($dualUser->hasRole('lecturer'));
        $this->assertTrue($dualUser->hasRole(['admin', 'lecturer']));
        $this->assertTrue($dualUser->isAdmin());
        $this->assertTrue($dualUser->isModerator());
        $this->assertFalse($dualUser->isLecturer());

        // Acting as dual user can access both admin and moderator dashboards
        $this->actingAs($dualUser)->getJson('/admin/dashboard')->assertStatus(200);
        $this->actingAs($dualUser)->getJson('/moderator/dashboard')->assertStatus(200);
        $this->actingAs($dualUser)->getJson('/lecturer/dashboard')->assertStatus(403);
    }
}
