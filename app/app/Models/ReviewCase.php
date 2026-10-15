<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ReviewCase extends Model
{
    protected $table = 'review_cases';

    protected $fillable = [
        'case_type',
        'target_question_revision_id',
        'target_examination_revision_id',
        'status',
    ];

    public function targetQuestionRevision(): BelongsTo
    {
        return $this->belongsTo(QuestionRevision::class, 'target_question_revision_id');
    }

    public function targetExaminationRevision(): BelongsTo
    {
        return $this->belongsTo(ExaminationRevision::class, 'target_examination_revision_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(ReviewAssignment::class);
    }

    public function decisions(): HasMany
    {
        return $this->hasMany(ReviewDecision::class);
    }
}
