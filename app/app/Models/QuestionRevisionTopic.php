<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\Pivot;

class QuestionRevisionTopic extends Pivot
{
    protected $table = 'question_revision_topics';

    public $incrementing = false;
    public $timestamps = false;

    protected $fillable = [
        'question_revision_id',
        'topic_id',
    ];

    public function questionRevision(): BelongsTo
    {
        return $this->belongsTo(QuestionRevision::class);
    }

    public function topic(): BelongsTo
    {
        return $this->belongsTo(Topic::class);
    }
}
