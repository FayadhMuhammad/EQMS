<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Department extends Model
{
    protected $table = 'departments';

    protected $fillable = [
        'institution_id',
        'code',
        'name',
    ];

    public function institution(): BelongsTo
    {
        return $this->belongsTo(Institution::class);
    }

    public function courses(): HasMany
    {
        return $this->hasMany(Course::class);
    }

    public function templateDefinitions(): HasMany
    {
        return $this->hasMany(TemplateDefinition::class);
    }
}
