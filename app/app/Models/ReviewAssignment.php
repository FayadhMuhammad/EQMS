<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReviewAssignment extends Model
{
    protected $table = 'review_assignments';

    protected $fillable = [
        'review_case_id',
        'moderator_id',
        'assigned_by',
        'status',
    ];

    public function reviewCase(): BelongsTo
    {
        return $this->belongsTo(ReviewCase::class);
    }

    public function moderator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'moderator_id');
    }

    public function assigner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_by');
    }
}
