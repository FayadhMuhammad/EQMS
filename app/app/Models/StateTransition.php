<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StateTransition extends Model
{
    const UPDATED_AT = null;

    protected $table = 'state_transitions';

    protected $fillable = [
        'target_type',
        'target_id',
        'prior_state',
        'resulting_state',
        'actor_id',
        'transition_reason',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'target_id' => 'integer',
            'created_at' => 'datetime',
        ];
    }

    /**
     * Actor who triggered this transition.
     */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    /**
     * Note: target_type and target_id form a loose polymorphic reference
     * to the subject entity (e.g. question_revision, examination_revision)
     * without an enforced database-level foreign key constraint.
     */
}
