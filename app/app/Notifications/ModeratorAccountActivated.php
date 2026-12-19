<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ModeratorAccountActivated extends Notification
{
    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(User $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Your EQMS Moderator access is approved')
            ->greeting('Hello '.$notifiable->name.',')
            ->line('Your request to join EQMS as a Moderator has been approved.')
            ->line('You can now sign in to review assigned lecturer submissions.')
            ->action('Sign in to EQMS', route('login', ['switch_account' => 1]))
            ->line('If you did not request Moderator access, please contact your EQMS administrator.');
    }
}
