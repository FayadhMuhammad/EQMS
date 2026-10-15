<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Question extends Model
{
    protected $table = 'questions';

    protected $fillable = [
        'course_id',
        'author_id',
        'status',
        'current_revision_id',
    ];

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function revisions(): HasMany
    {
        return $this->hasMany(QuestionRevision::class);
    }

    public function currentRevision(): BelongsTo
    {
        return $this->belongsTo(QuestionRevision::class, 'current_revision_id');
    }

    public function participations(): HasMany
    {
        return $this->hasMany(QuestionParticipation::class);
    }

    public function participants(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'question_participations')
            ->withPivot('participation_role');
    }

    public function scopeReadableBy(Builder $query, User|int $user): Builder
    {
        $userId = $user instanceof User ? $user->id : $user;

        return $query
            ->where('status', '!=', 'deleted')
            ->where(fn (Builder $query) => $query
                ->whereHas('course')
                ->orWhere('author_id', $userId)
                ->orWhereHas('participants', fn (Builder $participants) => $participants->where('users.id', $userId)));
    }
}
