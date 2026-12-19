<?php

namespace App\Http\Controllers;

use App\Models\PersonalSetting;
use App\Models\Role;
use App\Models\RoleAssignment;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Illuminate\Auth\Events\PasswordReset;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

class AuthController extends Controller
{
    public function showLanding(Request $request): Response|RedirectResponse
    {
        $user = Auth::user();

        if ($user?->isActive()) {
            return redirect()->route($this->landingRoute($user));
        }

        if (! $request->header('X-Inertia')) {
            return redirect()
                ->away(rtrim((string) config('app.url'), '/'))
                ->header('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0');
        }

        return Inertia::render('Landing');
    }

    /**
     * Display the login view.
     */
    public function showLogin(Request $request): Response|RedirectResponse
    {
        if ($redirect = $this->redirectBrowserToFrontend($request)) {
            return $redirect;
        }

        $switchAccount = $request->boolean('switch_account');

        if (! $switchAccount && Auth::check() && Auth::user()?->isActive()) {
            return redirect()->route($this->landingRoute(Auth::user()));
        }

        return Inertia::render('Auth/Login', [
            'switchAccount' => $switchAccount,
        ]);
    }

    /**
     * Handle an authentication attempt.
     */
    public function login(Request $request): RedirectResponse
    {
        $request->validate([
            'username' => ['required_without:email', 'string'],
            'email' => ['required_without:username', 'string'],
            'password' => ['required', 'string'],
            'remember' => ['nullable', 'boolean'],
        ]);

        $login = $request->input('username') ?? $request->input('email');
        $throttleKey = Str::transliterate(Str::lower($login) . '|' . $request->ip());

        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);

            throw ValidationException::withMessages([
                'username' => trans('auth.throttle', [
                    'seconds' => $seconds,
                    'minutes' => ceil($seconds / 60),
                ]),
            ]);
        }

        $normalizedLogin = Str::lower($login);
        $user = User::whereRaw('LOWER(name) = ?', [$normalizedLogin])
            ->orWhereRaw('LOWER(email) = ?', [$normalizedLogin])
            ->first();

        if (! $user || ! Hash::check($request->input('password'), $user->password)) {
            RateLimiter::hit($throttleKey);

            throw ValidationException::withMessages([
                'username' => 'The provided credentials do not match our records.',
            ]);
        }

        if (! $user->isActive()) {
            RateLimiter::hit($throttleKey);

            throw ValidationException::withMessages([
                'username' => $user->isPendingActivation()
                    ? 'Your account is awaiting moderator approval. We will email you once it is approved.'
                    : ($user->status === 'rejected'
                        ? 'Your Moderator access request was not approved. Please check your email for details.'
                        : 'Your account has been suspended. Please contact an administrator.'),
            ]);
        }

        RateLimiter::clear($throttleKey);

        Auth::login($user, $request->boolean('remember'));

        $request->session()->regenerate();

        return redirect()->route($this->landingRoute($user));
    }

    /**
     * Log the user out of the application.
     */
    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();

        $request->session()->invalidate();

        $request->session()->regenerateToken();

        return redirect()->route('login');
    }

    public function updatePassword(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'string', 'min:8', 'confirmed', 'different:current_password'],
        ]);

        $request->user()->forceFill([
            'password' => Hash::make($validated['password']),
            'remember_token' => Str::random(60),
        ])->save();

        return back()->with('success', 'Password updated successfully.');
    }

    public function showForgotPassword(Request $request): Response|RedirectResponse
    {
        if ($redirect = $this->redirectBrowserToFrontend($request)) {
            return $redirect;
        }

        return Inertia::render('Auth/ForgotPassword');
    }

    public function sendPasswordResetLink(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'username' => ['required', 'string', 'min:3', 'max:255'],
            'email' => ['required', 'email'],
        ]);

        $user = User::query()
            ->where('name', $validated['username'])
            ->where('email', $validated['email'])
            ->first();

        if (! $user) {
            Log::info('Password reset request not eligible.', ['outcome' => 'account_mismatch']);
        } else {
            try {
                $result = Password::sendResetLink(['email' => $validated['email']]);
            } catch (TransportExceptionInterface $exception) {
                Password::broker()->deleteToken($user);

                Log::warning('Password reset email transport failed.', [
                    'exception' => $exception::class,
                ]);

                throw $exception;
            }

            $outcome = match ($result) {
                Password::RESET_LINK_SENT => 'notification_dispatched',
                Password::RESET_THROTTLED => 'broker_throttled',
                Password::INVALID_USER => 'broker_user_not_found',
                default => 'broker_' . Str::snake($result),
            };

            Log::info('Password reset broker result.', ['outcome' => $outcome]);
        }

        return redirect()->route('password.request')->with(
            'status',
            'If your details match an EQMS account, check your inbox or spam folder for a reset link.'
        );
    }

    public function showResetPassword(Request $request, string $token): Response|RedirectResponse
    {
        if ($redirect = $this->redirectBrowserToFrontend($request)) {
            return $redirect;
        }

        return Inertia::render('Auth/ResetPassword', [
            'token' => $token,
            'email' => (string) $request->query('email', ''),
        ]);
    }

    public function resetPassword(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $status = Password::reset($validated, function (User $user, string $password): void {
            $user->forceFill([
                'password' => Hash::make($password),
                'remember_token' => Str::random(60),
            ])->save();

            event(new PasswordReset($user));
        });

        if ($status !== Password::PASSWORD_RESET) {
            return back()->withErrors([
                'email' => __($status),
            ]);
        }

        return redirect()->route('login')->with(
            'status',
            'Your password has been reset. You can now sign in with your new password.'
        );
    }

    /**
     * Display the lecturer registration view.
     */
    public function showRegister(Request $request): Response|RedirectResponse
    {
        if ($redirect = $this->redirectBrowserToFrontend($request)) {
            return $redirect;
        }

        if (Auth::check() && Auth::user()?->isActive()) {
            return redirect()->route($this->landingRoute(Auth::user()));
        }

        return Inertia::render('Auth/Register');
    }

    /**
     * Handle a Lecturer or Moderator self-registration request.
     */
    public function register(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'username' => [
                'required',
                'string',
                'min:3',
                'max:255',
                function ($attribute, $value, $fail): void {
                    $username = Str::lower(trim((string) $value));
                    if (User::query()->whereRaw('LOWER(name) = ?', [$username])->exists()) {
                        $fail(__('validation.unique', ['attribute' => 'username']));
                    }
                },
            ],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'role' => ['required', 'string', 'in:lecturer,moderator'],
        ]);

        DB::transaction(function () use ($validated): void {
            $user = User::create([
                'name' => $validated['username'],
                'email' => $validated['email'],
                'password' => Hash::make($validated['password']),
                'status' => $validated['role'] === 'moderator' ? 'pending_activation' : 'active',
            ]);

            $role = Role::firstOrCreate(
                ['name' => $validated['role']],
                [
                    'display_name' => ucfirst($validated['role']),
                    'description' => $validated['role'] === 'moderator' ? 'Question moderator' : 'Course lecturer',
                ],
            );

            RoleAssignment::create([
                'user_id' => $user->id,
                'role_id' => $role->id,
            ]);

            PersonalSetting::create([
                'user_id' => $user->id,
            ]);
        });

        $statusMessage = $validated['role'] === 'moderator'
            ? 'Your Moderator access request has been submitted. We will email you when it is approved.'
            : 'Lecturer account created successfully. You may now sign in.';

        return redirect()->route('login')->with('status', $statusMessage);
    }

    public function redirectToGoogle(Request $request): RedirectResponse|\Symfony\Component\HttpFoundation\RedirectResponse
    {
        return $this->startGoogleAuthentication($request, 'login');
    }

    public function redirectToGoogleRegistration(Request $request): RedirectResponse|\Symfony\Component\HttpFoundation\RedirectResponse
    {
        $validated = $request->validate([
            'role' => ['required', Rule::in(['lecturer', 'moderator'])],
        ]);

        return $this->startGoogleAuthentication($request, 'register', $validated['role']);
    }

    public function handleGoogleCallback(Request $request): RedirectResponse
    {
        $intent = $request->session()->pull('google_auth_intent', 'login');
        $registrationRole = $request->session()->pull('google_auth_role', 'lecturer');
        if (! in_array($registrationRole, ['lecturer', 'moderator'], true)) {
            $registrationRole = 'lecturer';
        }
        $fallbackRoute = $intent === 'register' ? 'register' : 'login';

        if ($request->query('error')) {
            return redirect()->route($fallbackRoute)->with(
                'error',
                'Google authentication was cancelled or could not be completed.'
            );
        }

        try {
            $googleUser = Socialite::driver('google')->user();
        } catch (InvalidStateException) {
            return redirect()->route($fallbackRoute)->with(
                'error',
                'Google sign-in expired or could not be verified. Please try again.'
            );
        }
        $googleId = trim((string) $googleUser->getId());
        $email = Str::lower(trim((string) $googleUser->getEmail()));
        $emailVerified = filter_var(
            $googleUser->user['email_verified'] ?? false,
            FILTER_VALIDATE_BOOLEAN
        );

        if ($googleId === '' || ! filter_var($email, FILTER_VALIDATE_EMAIL) || ! $emailVerified) {
            return redirect()->route($fallbackRoute)->with(
                'error',
                'Google did not provide a verified email address. No account was created or signed in.'
            );
        }

        [$user, $created] = DB::transaction(function () use ($googleId, $email, $googleUser, $intent, $registrationRole): array {
            $user = User::query()->where('google_id', $googleId)->first();

            if (! $user) {
                $user = User::query()->where('email', $email)->first();

                if ($user && $user->google_id && ! hash_equals($user->google_id, $googleId)) {
                    return [null, false];
                }

                if ($user && ! $user->isActive()) {
                    return [$user, false];
                }

                if ($user) {
                    $user->forceFill([
                        'google_id' => $googleId,
                        'email_verified_at' => $user->email_verified_at ?? now(),
                    ])->save();
                } else {
                    if ($intent !== 'register') {
                        return [null, false];
                    }

                    $name = trim((string) $googleUser->getName());
                    $name = $name !== '' ? $name : Str::before($email, '@');

                    $user = User::create([
                        'name' => $name,
                        'email' => $email,
                        'google_id' => $googleId,
                        'password' => Hash::make(Str::random(64)),
                        'status' => $registrationRole === 'moderator' ? 'pending_activation' : 'active',
                    ]);
                    $user->forceFill(['email_verified_at' => now()])->save();

                    $role = Role::firstOrCreate(
                        ['name' => $registrationRole],
                        [
                            'display_name' => ucfirst($registrationRole),
                            'description' => $registrationRole === 'moderator' ? 'Question moderator' : 'Course lecturer',
                        ]
                    );

                    RoleAssignment::create([
                        'user_id' => $user->id,
                        'role_id' => $role->id,
                    ]);

                    PersonalSetting::create(['user_id' => $user->id]);

                    return [$user, true];
                }
            }

            if ($user->isActive() && ! $user->roles()->exists()) {
                $lecturerRole = Role::firstOrCreate(
                    ['name' => 'lecturer'],
                    [
                        'display_name' => 'Lecturer',
                        'description' => 'Course lecturer',
                    ]
                );

                RoleAssignment::create([
                    'user_id' => $user->id,
                    'role_id' => $lecturerRole->id,
                ]);
            }

            return [$user, false];
        });

        if (! $user) {
            return redirect()->route($fallbackRoute)->with(
                'error',
                $intent === 'register'
                    ? 'This email is already linked to a different Google account. Use the Google account linked to your EQMS account or sign in with your password.'
                    : 'No active EQMS account is linked to this Google account. Please register first or contact an administrator.'
            );
        }

        if (! $user->isActive()) {
            if ($user->isPendingActivation()) {
                return redirect()->route('login')->with(
                    'status',
                    'Your Moderator access request has been submitted. We will email you when it is approved.'
                );
            }

            return redirect()->route($fallbackRoute)->with(
                'error',
                'Your account has been suspended. Please contact an administrator.'
            );
        }

        Auth::login($user);
        $request->session()->regenerate();

        $response = redirect()->route($this->landingRoute($user));

        if ($created) {
            $response->with('status', 'Your Google account was registered as a '.ucfirst($registrationRole).'.');
        }

        return $response;
    }

    private function redirectBrowserToFrontend(Request $request): ?RedirectResponse
    {
        if ($request->header('X-Inertia')) {
            return null;
        }

        return redirect()
            ->away(rtrim((string) config('app.url'), '/') . $request->getRequestUri())
            ->header('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0');
    }

    private function landingRoute(User $user): string
    {
        if ($user->isAdmin()) {
            return 'admin.dashboard';
        }

        if ($user->isModerator()) {
            return 'moderator.assignments.index';
        }

        return $user->isLecturer() ? 'lecturer.dashboard' : 'welcome';
    }

    private function startGoogleAuthentication(
        Request $request,
        string $intent,
        ?string $registrationRole = null
    ): RedirectResponse|\Symfony\Component\HttpFoundation\RedirectResponse {
        if (! config('services.google.client_id') || ! config('services.google.client_secret')) {
            return redirect()->route($intent === 'register' ? 'register' : 'login')->with(
                'error',
                'Google sign-in is not configured yet. Please contact an administrator.'
            );
        }

        $request->session()->put('google_auth_intent', $intent);
        if ($intent === 'register' && $registrationRole !== null) {
            $request->session()->put('google_auth_role', $registrationRole);
        }

        return Socialite::driver('google')
            ->scopes(['openid', 'email', 'profile'])
            ->with(['prompt' => 'select_account'])
            ->redirect();
    }
}
