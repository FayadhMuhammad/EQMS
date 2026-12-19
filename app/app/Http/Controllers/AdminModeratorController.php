<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Notifications\ModeratorAccountActivated;
use App\Notifications\ModeratorAccountRejected;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

class AdminModeratorController extends Controller
{
    public function activate(User $user): RedirectResponse
    {
        $moderator = $this->updatePendingModeratorStatus($user, 'active');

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

    public function reject(User $user): RedirectResponse
    {
        $moderator = $this->updatePendingModeratorStatus($user, 'rejected');

        try {
            $moderator->notify(new ModeratorAccountRejected);
        } catch (TransportExceptionInterface $exception) {
            Log::warning('Moderator rejection email could not be delivered.', [
                'user_id' => $moderator->id,
                'exception' => $exception::class,
            ]);

            return redirect()->route('admin.dashboard')->with(
                'warning',
                'Moderator access was rejected, but the notification email could not be sent. Please contact them directly.'
            );
        }

        return redirect()->route('admin.dashboard')
            ->with('success', 'Moderator access request rejected and an email was sent.');
    }

    private function updatePendingModeratorStatus(User $user, string $status): User
    {
        return DB::transaction(function () use ($user, $status): User {
            $moderator = User::query()->lockForUpdate()->findOrFail($user->id);
            abort_unless($moderator->isModerator() && $moderator->isPendingActivation(), 404);
            $moderator->update(['status' => $status]);

            return $moderator;
        });
    }
}
