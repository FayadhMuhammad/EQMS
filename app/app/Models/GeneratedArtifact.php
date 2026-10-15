<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GeneratedArtifact extends Model
{
    const UPDATED_AT = null;

    protected $table = 'generated_artifacts';

    protected $fillable = [
        'render_request_id',
        'file_path',
        'disk',
        'mime_type',
        'file_size_bytes',
        'sha256_checksum',
        'confidentiality_classification',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'file_size_bytes' => 'integer',
            'created_at' => 'datetime',
        ];
    }

    public function renderRequest(): BelongsTo
    {
        return $this->belongsTo(RenderRequest::class);
    }
}
