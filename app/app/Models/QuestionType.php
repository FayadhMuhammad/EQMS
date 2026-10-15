<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class QuestionType extends Model
{
    protected $table = 'question_types';

    protected $fillable = [
        'code',
        'name',
        'description',
    ];

    public function questionRevisions(): HasMany
    {
        return $this->hasMany(QuestionRevision::class);
    }
}
