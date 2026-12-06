<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReviewDecision extends Model
{
    const UPDATED_AT = null;

    protected $table = 'review_decisions';

    protected $fillable = [
        'review_case_id',
        'moderator_id',
        'decision',
        'feedback_comments',
        'annotations',
        'is_private_note',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'is_private_note' => 'boolean',
            'annotations' => 'array',
            'created_at' => 'datetime',
        ];
    }

    public function reviewCase(): BelongsTo
    {
        return $this->belongsTo(ReviewCase::class);
    }

    public function moderator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'moderator_id');
    }
}
