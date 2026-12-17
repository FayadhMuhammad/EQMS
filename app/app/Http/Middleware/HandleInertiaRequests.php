<?php

namespace App\Http\Middleware;

use App\Services\WorkspaceNotificationFeed;
use Closure;
use Illuminate\Http\Request;
use Inertia\Middleware;
use Inertia\Support\Header;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that is loaded on the first page visit.
     */
    protected $rootView = 'app';

    /**
     * Determine the current asset version.
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function handle(Request $request, Closure $next)
    {
        if ($request->header('X-EQMS-Next-Page') === '1') {
            $request->headers->set(Header::VERSION, $this->version($request) ?? '');

            if ($request->hasSession()) {
                $request->session()->reflash();
            }
        }

        return parent::handle($request, $next);
    }

    /**
     * Define the props that are shared by default.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'status' => $user->status,
                    'roles' => $user->relationLoaded('roles')
                        ? $user->roles->pluck('name')->toArray()
                        : $user->roles()->pluck('name')->toArray(),
                ] : null,
            ],
            'flash' => [
                'status' => fn () => $request->session()->get('status'),
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'warning' => fn () => $request->session()->get('warning'),
            ],
            'workspaceNotifications' => fn () => app(WorkspaceNotificationFeed::class)->forUser($user),
        ];
    }
}
