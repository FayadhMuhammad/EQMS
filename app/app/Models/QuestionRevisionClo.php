<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\Pivot;

class QuestionRevisionClo extends Pivot
{
    protected $table = 'question_revision_clos';

    public $incrementing = false;
    public $timestamps = false;

    protected $fillable = [
        'question_revision_id',
        'clo_id',
    ];

    public function questionRevision(): BelongsTo
    {
        return $this->belongsTo(QuestionRevision::class);
    }

    public function clo(): BelongsTo
    {
        return $this->belongsTo(Clo::class);
    }
}
