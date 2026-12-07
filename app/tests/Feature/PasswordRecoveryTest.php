<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class PasswordRecoveryTest extends TestCase
{
    use RefreshDatabase;

    public function test_forgot_password_and_login_pages_render(): void
    {
        $this->withHeaders([
            'X-Inertia' => 'true',
            'X-Inertia-Version' => '',
            'Accept' => 'application/json',
            'X-Requested-With' => 'XMLHttpRequest',
        ])
            ->get('/forgot-password')
            ->assertOk()
            ->assertJsonPath('component', 'Auth/ForgotPassword');

        $this->withHeaders([
            'X-Inertia' => 'true',
            'X-Inertia-Version' => '',
            'Accept' => 'application/json',
            'X-Requested-With' => 'XMLHttpRequest',
        ])
            ->get('/login')
            ->assertOk()
            ->assertJsonPath('component', 'Auth/Login');
    }

    public function test_reset_link_is_sent_for_an_existing_account_without_disclosing_account_existence(): void
    {
        Notification::fake();
        $user = User::create([
            'name' => 'passworduser',
            'email' => 'password.user@example.edu',
            'password' => Hash::make('OldPassword123!'),
            'status' => 'active',
        ]);

        $response = $this->post('/forgot-password', [
            'username' => $user->name,
            'email' => $user->email,
        ]);

        $response->assertRedirect('/forgot-password')
            ->assertSessionHas('status', 'If the username and email match an EQMS account, a reset link will be sent to that email. Check the inbox and spam/junk folder, then open the link to set a new password. If no email arrives, confirm the username and email match your account and wait 60 seconds before trying again.');
        Notification::assertSentTo($user, ResetPassword::class);
    }

    public function test_forgot_password_response_does_not_reveal_unknown_email(): void
    {
        Notification::fake();

        $this->post('/forgot-password', [
            'username' => 'unknownuser',
            'email' => 'unknown@example.edu',
        ])
            ->assertRedirect('/forgot-password')
            ->assertSessionHas('status', 'If the username and email match an EQMS account, a reset link will be sent to that email. Check the inbox and spam/junk folder, then open the link to set a new password. If no email arrives, confirm the username and email match your account and wait 60 seconds before trying again.');

        Notification::assertNothingSent();
    }

    public function test_reset_request_message_survives_csrf_bootstrap_before_page_render(): void
    {
        Notification::fake();
        $status = 'If the username and email match an EQMS account, a reset link will be sent to that email. Check the inbox and spam/junk folder, then open the link to set a new password. If no email arrives, confirm the username and email match your account and wait 60 seconds before trying again.';

        $this->post('/forgot-password', [
            'username' => 'unknownuser',
            'email' => 'unknown@example.edu',
        ])->assertRedirect('/forgot-password')
            ->assertSessionHas('status', $status);

        $this->get('/csrf-token?preserve_flash=1')->assertOk();
        $this->withHeaders([
            'X-Inertia' => 'true',
            'X-Inertia-Version' => '',
            'Accept' => 'application/json',
            'X-Requested-With' => 'XMLHttpRequest',
        ])
            ->get('/forgot-password')
            ->assertOk()
            ->assertJsonPath('props.flash.status', $status);

        Notification::assertNothingSent();
    }

    public function test_google_linked_account_can_request_a_password_reset(): void
    {
        Notification::fake();
        $user = User::create([
            'name' => 'googleuser',
            'email' => 'google.user@example.edu',
            'google_id' => 'google-account-id',
            'password' => Hash::make('RandomPassword123!'),
            'status' => 'active',
        ]);

        $this->post('/forgot-password', [
            'username' => $user->name,
            'email' => $user->email,
        ])
            ->assertRedirect('/forgot-password')
            ->assertSessionHas('status', 'If the username and email match an EQMS account, a reset link will be sent to that email. Check the inbox and spam/junk folder, then open the link to set a new password. If no email arrives, confirm the username and email match your account and wait 60 seconds before trying again.');

        Notification::assertSentTo($user, ResetPassword::class);
    }

    public function test_password_reset_requires_username_and_email_to_match_the_same_account(): void
    {
        Notification::fake();
        $user = User::create([
            'name' => 'passworduser',
            'email' => 'password.user@example.edu',
            'password' => Hash::make('OldPassword123!'),
            'status' => 'active',
        ]);

        $this->post('/forgot-password', [
            'username' => 'differentuser',
            'email' => $user->email,
        ])->assertRedirect('/forgot-password')
            ->assertSessionHas('status', 'If the username and email match an EQMS account, a reset link will be sent to that email. Check the inbox and spam/junk folder, then open the link to set a new password. If no email arrives, confirm the username and email match your account and wait 60 seconds before trying again.');

        Notification::assertNothingSent();
    }

    public function test_repeat_request_within_throttle_window_does_not_dispatch_another_notification(): void
    {
        Notification::fake();
        $user = User::create([
            'name' => 'throttleduser',
            'email' => 'throttled.user@example.edu',
            'password' => Hash::make('OldPassword123!'),
            'status' => 'active',
        ]);

        $payload = ['username' => $user->name, 'email' => $user->email];

        $this->post('/forgot-password', $payload)
            ->assertRedirect('/forgot-password')
            ->assertSessionHas('status', 'If the username and email match an EQMS account, a reset link will be sent to that email. Check the inbox and spam/junk folder, then open the link to set a new password. If no email arrives, confirm the username and email match your account and wait 60 seconds before trying again.');

        $this->post('/forgot-password', $payload)
            ->assertRedirect('/forgot-password')
            ->assertSessionHas('status', 'If the username and email match an EQMS account, a reset link will be sent to that email. Check the inbox and spam/junk folder, then open the link to set a new password. If no email arrives, confirm the username and email match your account and wait 60 seconds before trying again.');

        Notification::assertSentToTimes($user, ResetPassword::class, 1);
    }

    public function test_valid_reset_link_updates_password_and_can_only_be_used_once(): void
    {
        Notification::fake();
        $user = User::create([
            'name' => 'resetuser',
            'email' => 'reset.user@example.edu',
            'password' => Hash::make('OldPassword123!'),
            'status' => 'active',
        ]);

        $this->post('/forgot-password', [
            'username' => $user->name,
            'email' => $user->email,
        ])->assertRedirect('/forgot-password');

        $token = null;
        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $notification) use (&$token): bool {
            $token = $notification->token;

            return true;
        });
        $this->assertIsString($token);

        $this->withHeaders([
            'X-Inertia' => 'true',
            'X-Inertia-Version' => '',
            'Accept' => 'application/json',
            'X-Requested-With' => 'XMLHttpRequest',
        ])
            ->get('/reset-password/' . $token . '?email=' . urlencode($user->email))
            ->assertOk()
            ->assertJsonPath('component', 'Auth/ResetPassword')
            ->assertJsonPath('props.email', $user->email)
            ->assertJsonPath('props.token', $token);

        $this->post('/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertRedirect('/login')
            ->assertSessionHas('status', 'Your password has been reset. You can now sign in with your new password.');

        $this->assertTrue(Hash::check('NewPassword123!', $user->fresh()->password));

        $this->from('/reset-password/' . $token . '?email=' . urlencode($user->email))
            ->post('/reset-password', [
                'token' => $token,
                'email' => $user->email,
                'password' => 'AnotherPassword123!',
                'password_confirmation' => 'AnotherPassword123!',
            ])
            ->assertRedirect('/reset-password/' . $token . '?email=' . urlencode($user->email))
            ->assertSessionHasErrors('email');
    }

    public function test_reset_password_rejects_mismatched_confirmation(): void
    {
        $this->from('/reset-password/example-token?email=user%40example.edu')
            ->post('/reset-password', [
                'token' => 'example-token',
                'email' => 'user@example.edu',
                'password' => 'NewPassword123!',
                'password_confirmation' => 'DifferentPassword123!',
            ])
            ->assertRedirect('/reset-password/example-token?email=user%40example.edu')
            ->assertSessionHasErrors('password');
    }
}
