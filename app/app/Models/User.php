<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasFactory, Notifiable;

    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'users';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'google_id',
        'password',
        'status',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'google_id',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    /**
     * Check if user account status is active.
     */
    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    /**
     * Check if user account status is pending activation.
     */
    public function isPendingActivation(): bool
    {
        return $this->status === 'pending_activation';
    }

    /**
     * Check if the user has a specific role or any of the given roles.
     *
     * @param string|array<string> $roles
     */
    public function hasRole(string|array $roles): bool
    {
        $roleList = is_array($roles) ? $roles : func_get_args();
        $roleList = array_map('strtolower', $roleList);

        if ($this->relationLoaded('roles')) {
            return $this->roles->contains(fn ($role) => in_array(strtolower($role->name), $roleList, true));
        }

        return $this->roles()->whereIn('name', $roleList)->exists();
    }

    /**
     * Check if user is an Administrator.
     */
    public function isAdmin(): bool
    {
        return $this->hasRole('admin');
    }

    /**
     * Check if user is a Lecturer.
     */
    public function isLecturer(): bool
    {
        return $this->hasRole('lecturer');
    }

    /**
     * Check if user is a Moderator.
     */
    public function isModerator(): bool
    {
        return $this->hasRole('moderator');
    }

    /**
     * Role assignments for this user.
     */
    public function roleAssignments(): HasMany
    {
        return $this->hasMany(RoleAssignment::class);
    }

    /**
     * Roles assigned to this user.
     */
    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'role_assignments')
            ->withPivot('assigned_by')
            ->withTimestamps();
    }

    /**
     * Personal settings for this user.
     */
    public function personalSetting(): HasOne
    {
        return $this->hasOne(PersonalSetting::class);
    }

    /**
     * Questions authored by this user.
     */
    public function authoredQuestions(): HasMany
    {
        return $this->hasMany(Question::class, 'author_id');
    }

    /**
     * Question revisions authored by this user.
     */
    public function questionRevisions(): HasMany
    {
        return $this->hasMany(QuestionRevision::class, 'created_by');
    }

    /**
     * Examinations created by this user.
     */
    public function createdExaminations(): HasMany
    {
        return $this->hasMany(Examination::class, 'creator_id');
    }

    /**
     * Examination revisions created by this user.
     */
    public function createdExaminationRevisions(): HasMany
    {
        return $this->hasMany(ExaminationRevision::class, 'created_by');
    }

    /**
     * Examination collaboration memberships for this user.
     */
    public function collaborationMemberships(): HasMany
    {
        return $this->hasMany(CollaborationMembership::class);
    }

    /**
     * Moderation assignments for this user.
     */
    public function reviewAssignments(): HasMany
    {
        return $this->hasMany(ReviewAssignment::class, 'moderator_id');
    }

    /**
     * Moderation decisions recorded by this user.
     */
    public function reviewDecisions(): HasMany
    {
        return $this->hasMany(ReviewDecision::class, 'moderator_id');
    }

    /**
     * Audit events triggered by this user.
     */
    public function auditEvents(): HasMany
    {
        return $this->hasMany(AuditEvent::class, 'actor_id');
    }
}
