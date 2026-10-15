<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PersonalSetting extends Model
{
    protected $table = 'personal_settings';

    protected $fillable = [
        'user_id',
        'theme',
        'locale',
        'email_notifications',
        'preferences_json',
    ];

    protected function casts(): array
    {
        return [
            'email_notifications' => 'boolean',
            'preferences_json' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
