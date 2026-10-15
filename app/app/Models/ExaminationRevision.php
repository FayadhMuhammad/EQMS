<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ExaminationRevision extends Model
{
    const UPDATED_AT = null;

    protected $table = 'examination_revisions';

    protected $fillable = [
        'examination_id',
        'revision_number',
        'template_version_id',
        'instructions_text',
        'paper_html',
        'duration_minutes',
        'paper_meta',
        'total_marks',
        'created_by',
        'change_summary',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'revision_number' => 'integer',
            'duration_minutes' => 'integer',
            'paper_meta' => 'array',
            'total_marks' => 'decimal:2',
            'created_at' => 'datetime',
        ];
    }

    public function examination(): BelongsTo
    {
        return $this->belongsTo(Examination::class);
    }

    public function templateVersion(): BelongsTo
    {
        return $this->belongsTo(TemplateVersion::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function sections(): HasMany
    {
        return $this->hasMany(ExaminationSection::class);
    }

    public function reviewCases(): HasMany
    {
        return $this->hasMany(ReviewCase::class, 'target_examination_revision_id');
    }

    public function renderRequests(): HasMany
    {
        return $this->hasMany(RenderRequest::class);
    }
}
