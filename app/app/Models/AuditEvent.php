<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AuditEvent extends Model
{
    const UPDATED_AT = null;

    protected $table = 'audit_events';

    protected $fillable = [
        'actor_id',
        'event_type',
        'target_type',
        'target_id',
        'payload_json',
        'ip_address',
        'user_agent',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'target_id' => 'integer',
            'payload_json' => 'array',
            'created_at' => 'datetime',
        ];
    }

    /**
     * The user who triggered the audit event.
     */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    /**
     * Note: target_type and target_id form a loose polymorphic reference
     * to the audited domain entity without an enforced database-level foreign key constraint.
     */
}
