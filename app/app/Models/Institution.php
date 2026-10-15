<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Institution extends Model
{
    protected $table = 'institutions';

    protected $fillable = [
        'code',
        'name',
    ];

    public function departments(): HasMany
    {
        return $this->hasMany(Department::class);
    }

    public function templateDefinitions(): HasMany
    {
        return $this->hasMany(TemplateDefinition::class);
    }
}
