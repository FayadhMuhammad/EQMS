<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TemplateVersion extends Model
{
    const UPDATED_AT = null;

    protected $table = 'template_versions';

    protected $fillable = [
        'template_definition_id',
        'version_number',
        'layout_settings_json',
        'created_by',
        'is_approved',
        'is_draft',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'version_number' => 'integer',
            'layout_settings_json' => 'array',
            'is_approved' => 'boolean',
            'is_draft' => 'boolean',
            'created_at' => 'datetime',
        ];
    }

    public function templateDefinition(): BelongsTo
    {
        return $this->belongsTo(TemplateDefinition::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function examinationRevisions(): HasMany
    {
        return $this->hasMany(ExaminationRevision::class);
    }

    public function renderRequests(): HasMany
    {
        return $this->hasMany(RenderRequest::class);
    }
}
