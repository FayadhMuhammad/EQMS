<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RenderRequest extends Model
{
    protected $table = 'render_requests';

    protected $fillable = [
        'examination_revision_id',
        'template_version_id',
        'requested_by',
        'request_type',
        'status',
        'engine_reference',
        'error_diagnostics',
    ];

    public function examinationRevision(): BelongsTo
    {
        return $this->belongsTo(ExaminationRevision::class);
    }

    public function templateVersion(): BelongsTo
    {
        return $this->belongsTo(TemplateVersion::class);
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function artifacts(): HasMany
    {
        return $this->hasMany(GeneratedArtifact::class);
    }
}
