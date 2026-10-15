<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuestionSelection extends Model
{
    protected $table = 'question_selections';

    protected $fillable = [
        'examination_section_id',
        'question_revision_id',
        'sequence_order',
        'allocated_marks_override',
        'display_instructions',
    ];

    protected function casts(): array
    {
        return [
            'sequence_order' => 'integer',
            'allocated_marks_override' => 'decimal:2',
        ];
    }

    public function section(): BelongsTo
    {
        return $this->belongsTo(ExaminationSection::class, 'examination_section_id');
    }

    public function examinationSection(): BelongsTo
    {
        return $this->belongsTo(ExaminationSection::class, 'examination_section_id');
    }

    public function questionRevision(): BelongsTo
    {
        return $this->belongsTo(QuestionRevision::class, 'question_revision_id');
    }
}
