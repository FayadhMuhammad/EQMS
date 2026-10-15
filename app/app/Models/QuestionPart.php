<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuestionPart extends Model
{
    protected $table = 'question_parts';

    protected $fillable = [
        'question_revision_id',
        'sequence_order',
        'prompt_text',
        'marks',
        'suggested_answer',
        'answer_space_cm',
    ];

    protected function casts(): array
    {
        return [
            'sequence_order' => 'integer',
            'marks' => 'decimal:2',
            'answer_space_cm' => 'decimal:2',
        ];
    }

    public function questionRevision(): BelongsTo
    {
        return $this->belongsTo(QuestionRevision::class);
    }
}
