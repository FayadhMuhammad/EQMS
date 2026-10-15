<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class QuestionRevision extends Model
{
    const UPDATED_AT = null;

    protected $table = 'question_revisions';

    protected $fillable = [
        'question_id',
        'revision_number',
        'question_type_id',
        'prompt_text',
        'suggested_answer',
        'marking_scheme',
        'default_marks',
        'section',
        'question_number',
        'difficulty_level',
        'created_by',
        'change_reason',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'revision_number' => 'integer',
            'default_marks' => 'decimal:2',
            'created_at' => 'datetime',
        ];
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class);
    }

    public function questionType(): BelongsTo
    {
        return $this->belongsTo(QuestionType::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function clos(): BelongsToMany
    {
        return $this->belongsToMany(Clo::class, 'question_revision_clos');
    }

    public function topics(): BelongsToMany
    {
        return $this->belongsToMany(Topic::class, 'question_revision_topics');
    }

    public function questionSelections(): HasMany
    {
        return $this->hasMany(QuestionSelection::class);
    }

    public function options(): HasMany
    {
        return $this->hasMany(QuestionRevisionOption::class)->orderBy('sequence_order');
    }

    public function parts(): HasMany
    {
        return $this->hasMany(QuestionPart::class)->orderBy('sequence_order');
    }

    public function reviewCases(): HasMany
    {
        return $this->hasMany(ReviewCase::class, 'target_question_revision_id');
    }
}
