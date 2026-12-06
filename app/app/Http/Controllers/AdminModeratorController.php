<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;

class AdminModeratorController extends Controller
{
    public function activate(User $user): RedirectResponse
    {
        DB::transaction(function () use ($user): void {
            $user = User::query()->lockForUpdate()->findOrFail($user->id);
            abort_unless($user->isModerator() && $user->isPendingActivation(), 404);
            $user->update(['status' => 'active']);
        });

        return redirect()->route('admin.dashboard')
            ->with('success', 'Moderator account activated.');
    }
}
