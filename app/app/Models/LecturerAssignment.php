<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LecturerAssignment extends Model
{
    protected $fillable = [
        'title',
        'lecturer_id',
        'assigned_by',
        'course_id',
        'examination_id',
        'exam_type',
        'instructions',
        'due_at',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'due_at' => 'date:Y-m-d',
        ];
    }

    public function lecturer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'lecturer_id');
    }

    public function assigner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_by');
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function examination(): BelongsTo
    {
        return $this->belongsTo(Examination::class);
    }
}
