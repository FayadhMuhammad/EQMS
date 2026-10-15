<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Examination extends Model
{
    protected $table = 'examinations';

    protected $fillable = [
        'course_id',
        'academic_session_id',
        'course_offering_id',
        'title',
        'examination_session_label',
        'examination_date',
        'examination_time',
        'venue',
        'confidentiality_classification',
        'creator_id',
        'status',
        'current_revision_id',
    ];

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function academicSession(): BelongsTo
    {
        return $this->belongsTo(AcademicSession::class);
    }

    public function courseOffering(): BelongsTo
    {
        return $this->belongsTo(CourseOffering::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creator_id');
    }

    public function revisions(): HasMany
    {
        return $this->hasMany(ExaminationRevision::class);
    }

    public function currentRevision(): BelongsTo
    {
        return $this->belongsTo(ExaminationRevision::class, 'current_revision_id');
    }

    public function collaborationMemberships(): HasMany
    {
        return $this->hasMany(CollaborationMembership::class);
    }
}
