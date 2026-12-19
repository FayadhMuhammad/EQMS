<?php

namespace App\Http\Controllers;

use App\Services\WorkspaceNotificationFeed;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class WorkspaceNotificationController extends Controller
{
    public function markAsRead(
        Request $request,
        string $notificationId,
        WorkspaceNotificationFeed $feed,
    ): RedirectResponse {
        $feed->markAsRead($request->user(), $notificationId);

        return back();
    }

    public function markAllAsRead(
        Request $request,
        WorkspaceNotificationFeed $feed,
    ): RedirectResponse {
        $feed->markAllAsRead($request->user());

        return back();
    }
}
