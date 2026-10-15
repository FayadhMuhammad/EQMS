<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuestionParticipation extends Model
{
    const UPDATED_AT = null;

    protected $table = 'question_participations';

    protected $fillable = [
        'question_id',
        'user_id',
        'participation_role',
        'created_at',
    ];

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
