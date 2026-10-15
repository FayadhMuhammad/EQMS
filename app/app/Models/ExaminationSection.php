<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ExaminationSection extends Model
{
    protected $table = 'examination_sections';

    protected $fillable = [
        'examination_revision_id',
        'section_code',
        'title',
        'instructions',
        'sequence_order',
        'section_marks',
    ];

    protected function casts(): array
    {
        return [
            'sequence_order' => 'integer',
            'section_marks' => 'decimal:2',
        ];
    }

    public function examinationRevision(): BelongsTo
    {
        return $this->belongsTo(ExaminationRevision::class);
    }

    public function questionSelections(): HasMany
    {
        return $this->hasMany(QuestionSelection::class);
    }
}
