<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuestionRevisionOption extends Model
{
    protected $table = 'question_revision_options';

    protected $fillable = [
        'question_revision_id',
        'sequence_order',
        'option_text',
        'is_correct',
    ];

    protected function casts(): array
    {
        return [
            'sequence_order' => 'integer',
            'is_correct' => 'boolean',
        ];
    }

    public function questionRevision(): BelongsTo
    {
        return $this->belongsTo(QuestionRevision::class);
    }
}
