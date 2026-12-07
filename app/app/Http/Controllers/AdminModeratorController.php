<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Notifications\ModeratorAccountActivated;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

class AdminModeratorController extends Controller
{
    public function activate(User $user): RedirectResponse
    {
        $moderator = DB::transaction(function () use ($user): User {
            $moderator = User::query()->lockForUpdate()->findOrFail($user->id);
            abort_unless($moderator->isModerator() && $moderator->isPendingActivation(), 404);
            $moderator->update(['status' => 'active']);

            return $moderator;
        });

        try {
            $moderator->notify(new ModeratorAccountActivated);
        } catch (TransportExceptionInterface $exception) {
            Log::warning('Moderator activation email could not be delivered.', [
                'user_id' => $moderator->id,
                'exception' => $exception::class,
            ]);

            return redirect()->route('admin.dashboard')->with(
                'warning',
                'Moderator account activated, but the notification email could not be sent. Please contact them directly.'
            );
        }

        return redirect()->route('admin.dashboard')
            ->with('success', 'Moderator account activated and an approval email was sent.');
    }
}
