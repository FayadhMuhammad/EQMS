<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Clo extends Model
{
    protected $table = 'clos';

    protected $fillable = [
        'course_id',
        'code',
        'description',
    ];

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function questionRevisions(): BelongsToMany
    {
        return $this->belongsToMany(QuestionRevision::class, 'question_revision_clos');
    }
}
