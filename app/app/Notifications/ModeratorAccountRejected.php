<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ModeratorAccountRejected extends Notification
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
            ->subject('Your EQMS Moderator access request was not approved')
            ->greeting('Hello '.$notifiable->name.',')
            ->line('Your request to join EQMS as a Moderator was not approved.')
            ->line('If you believe this decision was made in error, please contact your EQMS administrator.');
    }
}
