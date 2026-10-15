<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Topic extends Model
{
    protected $table = 'topics';

    protected $fillable = [
        'course_id',
        'code',
        'name',
        'sequence_order',
    ];

    protected function casts(): array
    {
        return [
            'sequence_order' => 'integer',
        ];
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function questionRevisions(): BelongsToMany
    {
        return $this->belongsToMany(QuestionRevision::class, 'question_revision_topics');
    }

    public function collaborationMemberships(): HasMany
    {
        return $this->hasMany(CollaborationMembership::class);
    }
}
