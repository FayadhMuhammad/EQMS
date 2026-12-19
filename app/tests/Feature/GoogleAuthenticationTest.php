<?php

namespace Tests\Feature;

use App\Models\PersonalSetting;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Laravel\Socialite\Contracts\Provider;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Laravel\Socialite\Two\User as GoogleUser;
use Mockery;
use Tests\TestCase;

class GoogleAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_google_login_route_redirects_to_google_oauth(): void
    {
        config([
            'services.google.client_id' => 'test-client-id',
            'services.google.client_secret' => 'test-client-secret',
        ]);

        $provider = Mockery::mock(Provider::class);
        $provider->shouldReceive('scopes')
            ->once()
            ->with(['openid', 'email', 'profile'])
            ->andReturnSelf();
        $provider->shouldReceive('with')
            ->once()
            ->with(['prompt' => 'select_account'])
            ->andReturnSelf();
        $provider->shouldReceive('redirect')
            ->once()
            ->andReturn(redirect('https://accounts.google.test/oauth'));
        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);

        $this->get('/auth/google/redirect')
            ->assertRedirect('https://accounts.google.test/oauth');
    }

    public function test_google_registration_route_redirects_to_oauth_with_registration_intent(): void
    {
        config([
            'services.google.client_id' => 'test-client-id',
            'services.google.client_secret' => 'test-client-secret',
        ]);

        $provider = Mockery::mock(Provider::class);
        $provider->shouldReceive('scopes')
            ->once()
            ->with(['openid', 'email', 'profile'])
            ->andReturnSelf();
        $provider->shouldReceive('with')
            ->once()
            ->with(['prompt' => 'select_account'])
            ->andReturnSelf();
        $provider->shouldReceive('redirect')
            ->once()
            ->andReturn(redirect('https://accounts.google.test/oauth'));
        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);

        $this->get('/auth/google/register?role=moderator')
            ->assertRedirect('https://accounts.google.test/oauth')
            ->assertSessionHas('google_auth_intent', 'register')
            ->assertSessionHas('google_auth_role', 'moderator');
    }

    public function test_google_registration_requires_a_supported_role(): void
    {
        $this->from('/register')
            ->get('/auth/google/register?role=admin')
            ->assertRedirect('/register')
            ->assertSessionHasErrors('role');
    }

    public function test_google_callback_creates_and_authenticates_a_lecturer_account(): void
    {
        $this->mockGoogleUser(GoogleUser::fake([
            'id' => 'google-user-100',
            'name' => 'New Lecturer',
            'email' => 'new.lecturer@example.edu',
            'email_verified' => true,
        ]));

        $this->withSession(['google_auth_intent' => 'register'])
            ->get('/auth/google/callback')
            ->assertRedirect('/lecturer/dashboard')
            ->assertSessionHas('status', 'Your Google account was registered as a Lecturer.');

        $user = User::where('email', 'new.lecturer@example.edu')->firstOrFail();
        $this->assertAuthenticatedAs($user);
        $this->assertSame('google-user-100', $user->google_id);
        $this->assertSame('active', $user->status);
        $this->assertNotNull($user->email_verified_at);
        $this->assertTrue($user->isLecturer());
        $this->assertDatabaseCount('role_assignments', 1);
        $this->assertDatabaseHas('personal_settings', ['user_id' => $user->id]);
        $this->assertNotSame('new.lecturer@example.edu', $user->password);
    }

    public function test_google_moderator_registration_waits_for_approval_without_signing_in(): void
    {
        $this->mockGoogleUser(GoogleUser::fake([
            'id' => 'google-moderator-150',
            'name' => 'New Moderator',
            'email' => 'new.moderator@example.edu',
            'email_verified' => true,
        ]));

        $this->withSession([
            'google_auth_intent' => 'register',
            'google_auth_role' => 'moderator',
        ])
            ->get('/auth/google/callback')
            ->assertRedirect('/login')
            ->assertSessionHas('status', 'Your Moderator access request has been submitted. We will email you when it is approved.');

        $user = User::where('email', 'new.moderator@example.edu')->firstOrFail();
        $this->assertGuest();
        $this->assertSame('pending_activation', $user->status);
        $this->assertTrue($user->isModerator());
        $this->assertFalse($user->isLecturer());
        $this->assertDatabaseCount('role_assignments', 1);
        $this->assertDatabaseHas('personal_settings', ['user_id' => $user->id]);
    }

    public function test_google_sign_in_does_not_register_an_unknown_account_as_a_lecturer(): void
    {
        $this->mockGoogleUser(GoogleUser::fake([
            'id' => 'google-unknown-175',
            'name' => 'Unknown User',
            'email' => 'unknown.google@example.edu',
            'email_verified' => true,
        ]));

        $this->withSession(['google_auth_intent' => 'login'])
            ->get('/auth/google/callback')
            ->assertRedirect('/login')
            ->assertSessionHas('error');

        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['email' => 'unknown.google@example.edu']);
    }

    public function test_google_callback_shows_retry_message_when_oauth_state_is_invalid(): void
    {
        $provider = Mockery::mock(Provider::class);
        $provider->shouldReceive('user')
            ->once()
            ->andThrow(new InvalidStateException());
        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);

        $this->withSession(['google_auth_intent' => 'register'])
            ->get('/auth/google/callback')
            ->assertRedirect('/register')
            ->assertSessionHas('error', 'Google sign-in expired or could not be verified. Please try again.');

        $this->assertGuest();
        $this->assertDatabaseCount('users', 0);
    }

    public function test_google_registration_explains_when_email_is_linked_to_another_google_account(): void
    {
        $lecturerRole = Role::create(['name' => 'lecturer', 'display_name' => 'Lecturer']);
        $existingUser = User::create([
            'name' => 'existinglecturer',
            'email' => 'existing.lecturer@example.edu',
            'google_id' => 'previous-google-account',
            'password' => Hash::make('ExistingPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $existingUser->id, 'role_id' => $lecturerRole->id]);

        $this->mockGoogleUser(GoogleUser::fake([
            'id' => 'different-google-account',
            'name' => 'Existing Lecturer',
            'email' => 'existing.lecturer@example.edu',
            'email_verified' => true,
        ]));

        $this->withSession(['google_auth_intent' => 'register'])
            ->get('/auth/google/callback')
            ->assertRedirect('/register')
            ->assertSessionHas(
                'error',
                'This email is already linked to a different Google account. Use the Google account linked to your EQMS account or sign in with your password.'
            );

        $this->assertGuest();
        $this->assertSame('previous-google-account', $existingUser->fresh()->google_id);
    }

    public function test_authenticated_lecturer_visiting_the_landing_page_is_sent_to_the_dashboard(): void
    {
        $lecturerRole = Role::create(['name' => 'lecturer', 'display_name' => 'Lecturer']);
        $lecturer = User::create([
            'name' => 'authenticatedlecturer',
            'email' => 'authenticated.lecturer@example.edu',
            'password' => Hash::make('ExistingPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $lecturer->id, 'role_id' => $lecturerRole->id]);

        $this->actingAs($lecturer)
            ->withHeaders(['X-Inertia' => 'true'])
            ->get('/')
            ->assertRedirect(route('lecturer.dashboard'));
    }

    public function test_google_callback_links_an_existing_verified_email_without_granting_a_role(): void
    {
        $adminRole = Role::create(['name' => 'admin', 'display_name' => 'Admin']);
        $existingUser = User::create([
            'name' => 'existingadmin',
            'email' => 'existing.admin@example.edu',
            'password' => Hash::make('ExistingPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $existingUser->id, 'role_id' => $adminRole->id]);

        $this->mockGoogleUser(GoogleUser::fake([
            'id' => 'google-admin-200',
            'name' => 'Existing Admin',
            'email' => 'existing.admin@example.edu',
            'email_verified' => true,
        ]));

        $this->withSession(['google_auth_intent' => 'login'])
            ->get('/auth/google/callback')
            ->assertRedirect('/admin/dashboard');

        $existingUser->refresh();
        $this->assertAuthenticatedAs($existingUser);
        $this->assertSame('google-admin-200', $existingUser->google_id);
        $this->assertTrue($existingUser->isAdmin());
        $this->assertFalse($existingUser->isLecturer());
        $this->assertDatabaseCount('role_assignments', 1);
    }

    public function test_google_callback_links_an_existing_lecturer_and_redirects_to_the_dashboard(): void
    {
        $lecturerRole = Role::create(['name' => 'lecturer', 'display_name' => 'Lecturer']);
        $existingUser = User::create([
            'name' => 'existinglecturer',
            'email' => 'existing.lecturer@example.edu',
            'password' => Hash::make('ExistingPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $existingUser->id, 'role_id' => $lecturerRole->id]);

        $this->mockGoogleUser(GoogleUser::fake([
            'id' => 'google-lecturer-250',
            'name' => 'Existing Lecturer',
            'email' => 'existing.lecturer@example.edu',
            'email_verified' => true,
        ]));

        $this->withSession(['google_auth_intent' => 'login'])
            ->get('/auth/google/callback')
            ->assertRedirect('/lecturer/dashboard');

        $existingUser->refresh();
        $this->assertAuthenticatedAs($existingUser);
        $this->assertSame('google-lecturer-250', $existingUser->google_id);
        $this->assertTrue($existingUser->isLecturer());
        $this->assertDatabaseCount('role_assignments', 1);
    }

    public function test_google_callback_assigns_lecturer_to_an_existing_roleless_account(): void
    {
        $existingUser = User::create([
            'name' => 'existingrolelessuser',
            'email' => 'existing.roleless@example.edu',
            'password' => Hash::make('ExistingPassword123!'),
            'status' => 'active',
        ]);

        $this->mockGoogleUser(GoogleUser::fake([
            'id' => 'google-roleless-260',
            'name' => 'Existing Roleless User',
            'email' => 'existing.roleless@example.edu',
            'email_verified' => true,
        ]));

        $this->withSession(['google_auth_intent' => 'login'])
            ->get('/auth/google/callback')
            ->assertRedirect('/lecturer/dashboard');

        $existingUser->refresh();
        $this->assertAuthenticatedAs($existingUser);
        $this->assertSame('google-roleless-260', $existingUser->google_id);
        $this->assertTrue($existingUser->isLecturer());
        $this->assertDatabaseCount('role_assignments', 1);
    }

    public function test_google_callback_authenticates_an_already_linked_lecturer(): void
    {
        $lecturerRole = Role::create(['name' => 'lecturer', 'display_name' => 'Lecturer']);
        $existingUser = User::create([
            'name' => 'linkedlecturer',
            'email' => 'linked.lecturer@example.edu',
            'google_id' => 'google-lecturer-275',
            'password' => Hash::make('ExistingPassword123!'),
            'status' => 'active',
        ]);
        RoleAssignment::create(['user_id' => $existingUser->id, 'role_id' => $lecturerRole->id]);

        $this->mockGoogleUser(GoogleUser::fake([
            'id' => 'google-lecturer-275',
            'name' => 'Linked Lecturer',
            'email' => 'linked.lecturer@example.edu',
            'email_verified' => true,
        ]));

        $this->withSession(['google_auth_intent' => 'login'])
            ->get('/auth/google/callback')
            ->assertRedirect('/lecturer/dashboard');

        $existingUser->refresh();
        $this->assertAuthenticatedAs($existingUser);
        $this->assertTrue($existingUser->isLecturer());
        $this->assertDatabaseCount('role_assignments', 1);
    }

    public function test_google_callback_rejects_unverified_email_without_creating_an_account(): void
    {
        $this->mockGoogleUser(GoogleUser::fake([
            'id' => 'google-user-300',
            'name' => 'Unverified User',
            'email' => 'unverified@example.edu',
            'email_verified' => false,
        ]));

        $this->withSession(['google_auth_intent' => 'register'])
            ->get('/auth/google/callback')
            ->assertRedirect('/register')
            ->assertSessionHas('error');

        $this->assertGuest();
        $this->assertDatabaseCount('users', 0);
    }

    public function test_google_callback_does_not_authenticate_inactive_accounts(): void
    {
        $user = User::create([
            'name' => 'inactivelecturer',
            'email' => 'inactive@example.edu',
            'password' => Hash::make('ExistingPassword123!'),
            'status' => 'suspended',
        ]);

        $this->mockGoogleUser(GoogleUser::fake([
            'id' => 'google-user-400',
            'name' => 'Inactive Lecturer',
            'email' => 'inactive@example.edu',
            'email_verified' => true,
        ]));

        $this->withSession(['google_auth_intent' => 'login'])
            ->get('/auth/google/callback')
            ->assertRedirect('/login')
            ->assertSessionHas('error');

        $this->assertGuest();
        $this->assertNull($user->fresh()->google_id);
        $this->assertDatabaseCount('users', 1);
    }

    public function test_google_oauth_reports_missing_provider_configuration(): void
    {
        config([
            'services.google.client_id' => null,
            'services.google.client_secret' => null,
        ]);

        $this->get('/auth/google/redirect')
            ->assertRedirect('/login')
            ->assertSessionHas('error');
    }

    private function mockGoogleUser(GoogleUser $googleUser): void
    {
        config([
            'services.google.client_id' => 'test-client-id',
            'services.google.client_secret' => 'test-client-secret',
        ]);

        $provider = Mockery::mock(Provider::class);
        $provider->shouldReceive('user')->once()->andReturn($googleUser);
        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);
    }
}
